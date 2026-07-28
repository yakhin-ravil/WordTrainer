import mongoose from "mongoose";
import WordModel from "../models/Word.js";
import UserModel from "../models/User.js";
import { calculateFsrs } from "../utils/fsrs.js";

const WORDS_PER_SESSION = 20;

function sm2(quality, repetitions, previousInterval, easinessFactor) {
    let newEasinessFactor, newInterval, newRepetitions;

    if (quality >= 3) {
        // Правильный ответ
        if (repetitions === 0) {
            newInterval = 1;
        } else if (repetitions === 1) {
            newInterval = 6;
        } else {
            newInterval = Math.round(previousInterval * easinessFactor);
        }
        newRepetitions = repetitions + 1;
        newEasinessFactor = easinessFactor + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02));
        if (newEasinessFactor < 1.3) newEasinessFactor = 1.3;
    } else {
        // Неправильный ответ
        newRepetitions = 0;
        newInterval = 1;
        newEasinessFactor = easinessFactor;
    }
    return { newRepetitions, newInterval, newEasinessFactor };
}

// Получить следующее слово для повторения
export const getNextWord = async (req, res) => {
    try {
        const now = new Date();
        const user = await UserModel.findById(req.userId);

        const words = await WordModel.find({
            student: req.userId,
            status: 'learning',
            nextReviewDate: { $lte: now }
        }).populate('category', 'name');

        if (words.length === 0) {
            return res.json({ message: "Нет слов для повторения сегодня" });
        }

        const randomIndex = Math.floor(Math.random() * words.length);
        const nextWord = words[randomIndex];

        res.json({
            word: nextWord,
            remaining: words.length - 1,
            total: words.length,
            activeAlgorithm: user.algorithm, // Передаем активный алгоритм фронтенду
            ratingGuide: user.algorithm === 'FSRS' ? {
                1: "Again (Не помню)",
                2: "Hard (Трудно)",
                3: "Good (Хорошо)",
                4: "Easy (Легко)"
            } : {
                5: "Идеально", 4: "С колебанием", 3: "С трудом",
                2: "Знакомо", 1: "Почти незнакомо", 0: "Провал"
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка получения слова" });
    }
};

export const getSequentialQuizQuestion = async (req, res) => {
    try {
        const now = new Date();
        const offset = parseInt(req.query.offset) || 0;
        const user = await UserModel.findById(req.userId);

        if (offset === 0 || !req.session.dueWordIds) {

            const totalDueOverall = await WordModel.countDocuments({
                student: req.userId,
                nextReviewDate: { $lte: now }
            });

            const dueWords = await WordModel.find({
                student: req.userId,
                status: 'learning',
                nextReviewDate: { $lte: now }
            })
                .sort({ nextReviewDate: 1 })
                .limit(WORDS_PER_SESSION);

            req.session.dueWordIds = dueWords.map(w => w._id.toString());
            req.session.totalDueOverall = totalDueOverall;
            req.session.sessionLimit = dueWords.length;
        }

        const { dueWordIds, totalDueOverall, sessionLimit } = req.session;


        if (offset >= dueWordIds.length) {

            req.session.dueWordIds = null;
            return res.status(400).json({
                message: "Сессия завершена",
                remainingOverall: totalDueOverall - sessionLimit
            });
        }

        const wordId = dueWordIds[offset];
        const correctWord = await WordModel.findById(wordId);

        if (!correctWord) {
            return res.status(404).json({ message: "Слово не найдено" });
        }


        const otherWords = await WordModel.aggregate([
            {
                $match: {
                    student: new mongoose.Types.ObjectId(req.userId),
                    _id: { $ne: new mongoose.Types.ObjectId(wordId) }
                }
            },
            { $sample: { size: 3 } }
        ]);

        let options = [
            { text: correctWord.english, isCorrect: true },
            ...otherWords.map(w => ({ text: w.english, isCorrect: false }))
        ];
        options = options.sort(() => Math.random() - 0.5);

        res.json({
            question: correctWord.russian,
            options: options.map(opt => opt.text),
            correctWordId: correctWord._id,
            totalDue: sessionLimit,
            totalOverall: totalDueOverall,
            currentIndex: offset + 1,
            activeAlgorithm: user.algorithm
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка формирования вопроса" });
    }
};

// Получить слово для тренировки
export const getQuizQuestion = async (req, res) => {
    try {
        const now = new Date();

        const dueWords = await WordModel.find({
            student: req.userId,
            status: 'learning',
            nextReviewDate: { $lte: now }
        });

        if (dueWords.length === 0) {
            return res.status(400).json({ message: "Сегодня нет слов для повторения" });
        }

        const randomIndex = Math.floor(Math.random() * dueWords.length);
        const correctWord = dueWords[randomIndex];

        const otherWords = dueWords.filter((_, idx) => idx !== randomIndex);
        const distractors = otherWords.sort(() => 0.5 - Math.random()).slice(0, 3);

        const user = await UserModel.findById(req.userId);

        if (distractors.length < 3) {
            const anyOther = await WordModel.find({ student: req.userId, _id: { $ne: correctWord._id } });
            const needed = 3 - distractors.length;
            for (let i = 0; i < needed && i < anyOther.length; i++) {
                distractors.push(anyOther[i]);
            }
        }

        const options = [
            { text: correctWord.english, isCorrect: true },
            ...distractors.map(w => ({ text: w.english, isCorrect: false }))
        ];
        for (let i = options.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [options[i], options[j]] = [options[j], options[i]];
        }

        res.json({
            question: correctWord.russian,
            options: options.map(opt => opt.text),
            correctWordId: correctWord._id,
            totalDue: dueWords.length,
            currentIndex: randomIndex + 1,
            activeAlgorithm: user.algorithm
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка формирования вопроса" });
    }
};

// Проверка ответа и обработка оценки
export const checkQuizAnswer = async (req, res) => {
    try {
        const { wordId, selectedOption } = req.body;
        const word = await WordModel.findOne({ _id: wordId, student: req.userId });
        const user = await UserModel.findById(req.userId);

        if (!word) {
            return res.status(404).json({ message: "Слово не найдено" });
        }

        const isCorrect = (word.english === selectedOption);
        
        res.json({
            isCorrect,
            correctAnswer: word.english,
            needRating: true,
            activeAlgorithm: user.algorithm
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка проверки ответа" });
    }
};

// Финальная обработка ответа и запись алгоритма
export const submitAnswer = async (req, res) => {
    try {
        const { wordId } = req.params;
        const { rating } = req.body; // Оценка с кнопок
        const user = await UserModel.findById(req.userId);

        const word = await WordModel.findOne({ _id: wordId, student: req.userId });
        if (!word) return res.status(404).json({ message: "Слово не найдено" });

        let nextInterval = 1;

        if (user.algorithm === 'FSRS') {
            const fsrsResult = calculateFsrs(rating, word, user.fsrsWeights, user.desiredRetention);
            
            word.stability = fsrsResult.stability;
            word.difficulty = fsrsResult.difficulty;
            word.lapses = fsrsResult.lapses;
            word.state = fsrsResult.state;
            word.lastReviewDate = fsrsResult.lastReviewDate;
            
            word.interval = fsrsResult.interval; 
            nextInterval = fsrsResult.interval;
        } else {
            const { newRepetitions, newInterval, newEasinessFactor } = sm2(
                rating,
                word.repetitions,
                word.interval,
                word.easinessFactor
            );
            word.repetitions = newRepetitions;
            word.interval = newInterval;
            word.easinessFactor = newEasinessFactor;
            nextInterval = newInterval;
        }

        const nextDate = new Date();
        nextDate.setDate(nextDate.getDate() + nextInterval);
        word.nextReviewDate = nextDate;

        if (word.interval > 30 || word.stability > 30) {
            word.status = 'learned';
        }

        await word.save();
        res.json({ message: "Ответ принят", nextReviewDate: word.nextReviewDate });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка обработки ответа" });
    }
};

export const rescheduleCards = async (req, res) => {
    try {
        const user = await UserModel.findById(req.userId);
        const words = await WordModel.find({ student: req.userId });

        for (let word of words) {
            if (user.algorithm === 'FSRS') {

                const pseudoRating = word.repetitions > 0 ? 3 : 1;
                const fsrsResult = calculateFsrs(pseudoRating, word, user.fsrsWeights, user.desiredRetention);

                word.stability = fsrsResult.stability;
                word.difficulty = fsrsResult.difficulty;
                word.state = fsrsResult.state;
                word.lastReviewDate = new Date();

                const nextDate = new Date();
                nextDate.setDate(nextDate.getDate() + fsrsResult.interval);
                word.nextReviewDate = nextDate;
            } else {
                word.interval = Math.round(word.stability) || 1;
                const nextDate = new Date();
                nextDate.setDate(nextDate.getDate() + word.interval);
                word.nextReviewDate = nextDate;
            }
            await word.save();
        }

        res.json({ message: "Все карточки успешно перепланированы под новый алгоритм!" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка при перепланировании карт" });
    }
};

export const getTrainingStats = async (req, res) => {
    try {
        const now = new Date();
        const dueToday = await WordModel.countDocuments({
            student: req.userId,
            status: 'learning',
            nextReviewDate: { $lte: now }
        });
        const learning = await WordModel.countDocuments({
            student: req.userId,
            status: 'learning'
        });
        const learned = await WordModel.countDocuments({
            student: req.userId,
            status: 'learned'
        });

        res.json({
            dueToday,
            learning,
            learned,
            total: learning + learned
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка получения статистики" });
    }
};

function generateCrosswordGrid(wordsPool) {
    const GRID_SIZE = 30;
    let grid = Array(GRID_SIZE).fill(null).map(() => Array(GRID_SIZE).fill(null));

    const words = wordsPool.map(w => {
        const wordId = w._id ? w._id.toString() : (w.id ? w.id.toString() : '');

        return {
            id: wordId,
            en: (w.english || w.en || '').toUpperCase().replace(/[^A-Z]/g, ''),
            ru: w.russian || w.ru,
            placed: false
        };
    }).filter(w => w.en.length >= 2);

    if (words.length === 0) return null;

    words.sort((a, b) => b.en.length - a.en.length);

    let placedWords = [];

    // Размещаем первое (самое длинное) слово по центру горизонтально
    const firstWord = words[0];
    const startX = Math.floor(GRID_SIZE / 2) - Math.floor(firstWord.en.length / 2);
    const startY = Math.floor(GRID_SIZE / 2);

    for (let i = 0; i < firstWord.en.length; i++) {
        grid[startY][startX + i] = { letter: firstWord.en[i], wordIds: [firstWord.id] };
    }
    firstWord.placed = true;
    placedWords.push({ ...firstWord, x: startX, y: startY, direction: 'across' });

    for (let attempt = 0; attempt < 3; attempt++) {
        for (let word of words) {
            if (word.placed) continue;

            let bestPlacement = null;

            // Ищем пересечения с уже размещенными буквами на поле
            for (let y = 1; y < GRID_SIZE - 1; y++) {
                for (let x = 1; x < GRID_SIZE - 1; x++) {
                    if (grid[y][x]) {
                        const letter = grid[y][x].letter;
                        const letterIdx = word.en.indexOf(letter);

                        if (letterIdx !== -1) {
                            // Проверяем две ориентации: вертикально и горизонтально
                            const directions = ['down', 'across'];
                            for (let dir of directions) {
                                let canPlace = true;
                                let wStartX = dir === 'across' ? x - letterIdx : x;
                                let wStartY = dir === 'down' ? y - letterIdx : y;

                                // Проверяем границы сетки
                                if (wStartX < 1 || wStartY < 1 ||
                                    (dir === 'across' && wStartX + word.en.length >= GRID_SIZE - 1) ||
                                    (dir === 'down' && wStartY + word.en.length >= GRID_SIZE - 1)) {
                                    continue;
                                }

                                // Валидация наложений и соседства клеток
                                for (let i = 0; i < word.en.length; i++) {
                                    let curX = dir === 'across' ? wStartX + i : wStartX;
                                    let curY = dir === 'down' ? wStartY + i : wStartY;

                                    let currentCell = grid[curY][curX];
                                    if (currentCell) {
                                        // Если клетка занята, буквы должны совпадать
                                        if (currentCell.letter !== word.en[i]) {
                                            canPlace = false;
                                            break;
                                        }
                                    } else {
                                        // Проверяем, чтобы рядом не было чужих параллельных букв (чтобы слова не слипались)
                                        if (dir === 'across') {
                                            if (grid[curY - 1][curX] || grid[curY + 1][curX]) { canPlace = false; break; }
                                        } else {
                                            if (grid[curY][curX - 1] || grid[curY][curX + 1]) { canPlace = false; break; }
                                        }
                                    }
                                }

                                // Проверка пустых клеток перед началом и после конца слова
                                if (dir === 'across') {
                                    if (grid[wStartY][wStartX - 1] || grid[wStartY][wStartX + word.en.length]) canPlace = false;
                                } else {
                                    if (grid[wStartY - 1][wStartX] || grid[wStartY + word.en.length][wStartX]) canPlace = false;
                                }

                                if (canPlace) {
                                    bestPlacement = { x: wStartX, y: wStartY, direction: dir };
                                    break;
                                }
                            }
                        }
                    }
                    if (bestPlacement) break;
                }
                if (bestPlacement) break;
            }

            // Если нашли куда встроить слово — строим его на сетке
            if (bestPlacement) {
                word.placed = true;
                for (let i = 0; i < word.en.length; i++) {
                    let curX = bestPlacement.direction === 'across' ? bestPlacement.x + i : bestPlacement.x;
                    let curY = bestPlacement.direction === 'down' ? bestPlacement.y + i : bestPlacement.y;

                    if (grid[curY][curX]) {
                        grid[curY][curX].wordIds.push(word.id);
                    } else {
                        grid[curY][curX] = { letter: word.en[i], wordIds: [word.id] };
                    }
                }
                placedWords.push({ ...word, ...bestPlacement });
            }
        }
    }

    if (placedWords.length < 3) return null;

    let minX = GRID_SIZE, maxX = 0, minY = GRID_SIZE, maxY = 0;
    for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
            if (grid[y][x]) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
            }
        }
    }

    // Добавим небольшой отступ в 1 клетку
    minX = Math.max(0, minX - 1);
    minY = Math.max(0, minY - 1);
    maxX = Math.min(GRID_SIZE - 1, maxX + 1);
    maxY = Math.min(GRID_SIZE - 1, maxY + 1);

    const croppedRows = maxY - minY + 1;
    const croppedCols = maxX - minX + 1;

    let finalGrid = Array(croppedRows).fill(null).map(() => Array(croppedCols).fill(null));

    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            if (grid[y][x]) {
                finalGrid[y - minY][x - minX] = grid[y][x];
            }
        }
    }

    placedWords.forEach(w => {
        w.x = w.x - minX;
        w.y = w.y - minY;
    });

    return { grid: finalGrid, words: placedWords, rows: croppedRows, cols: croppedCols };
}

// Получение данных для кроссворда
export const getCrosswordData = async (req, res) => {
    try {
        // Проверяем общее количество слов в словаре ученика
        const totalCount = await WordModel.countDocuments({ student: req.userId });

        if (totalCount < 15) {
            return res.status(400).json({
                code: 'NOT_ENOUGH_WORDS',
                message: `Вам необходимо добавить еще немного слов. Кроссворд станет доступен, когда в вашем словаре будет хотя бы 15 слов (сейчас: ${totalCount}).`
            });
        }

        // Достаем случайные 35 слов для хорошего пула (чтобы алгоритму было из чего выбирать пересечения)
        const wordsPool = await WordModel.aggregate([
            { $match: { student: new mongoose.Types.ObjectId(req.userId) } },
            { $sample: { size: 35 } }
        ]);

        // Пробуем сгенерировать сетку
        let crossword = null;
        for (let attempt = 0; attempt < 8; attempt++) {
            const shuffledPool = wordsPool.sort(() => Math.random() - 0.5);
            const rawCrossword = generateCrosswordGrid(shuffledPool);

            if (rawCrossword && rawCrossword.words.length >= 15) {
                const final15Words = rawCrossword.words.slice(0, 15);
                crossword = generateCrosswordGrid(final15Words);

                if (crossword) break;
            }
        }

        // Если после всех попыток не удалось собрать плотную сетку ровно из 15 слов
        if (!crossword) {
            return res.status(422).json({
                message: "Не удалось составить оптимальную сетку из 15 слов. Попробуйте запустить тренировку снова или позже, когда в вашем словаре будет больше слов!"
            });
        }

        let acrossClues = [];
        let downClues = [];
        let clueCounter = 1;

        crossword.words.forEach(w => {
            w.clueNumber = clueCounter++;

            if (crossword.grid[w.y] && crossword.grid[w.y][w.x]) {
                if (!crossword.grid[w.y][w.x].number) {
                    crossword.grid[w.y][w.x].number = w.clueNumber;
                }
            }

            const clueData = {
                id: w.id,
                number: w.clueNumber,
                russian: w.ru,
                length: w.en.length,
                x: w.x,
                y: w.y,
                direction: w.direction
            };

            if (w.direction === 'across') acrossClues.push(clueData);
            else downClues.push(clueData);
        });

        res.json({
            rows: crossword.rows,
            cols: crossword.cols,
            grid: crossword.grid,
            clues: {
                across: acrossClues,
                down: downClues
            }
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка генерации кроссворда" });
    }
};