import mongoose from "mongoose";
import WordModel from "../models/Word.js";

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
        // Ищем все слова ученика, у которых наступила дата повторения
        const words = await WordModel.find({
            student: req.userId,
            nextReviewDate: { $lte: now }
        }).populate('category', 'name');

        if (words.length === 0) {
            return res.json({ message: "Нет слов для повторения сегодня" });
        }

        // Берём случайное слово
        const randomIndex = Math.floor(Math.random() * words.length);
        const nextWord = words[randomIndex];

        res.json({
            word: nextWord,
            remaining: words.length - 1,
            total: words.length,

            ratingGuide: {
                5: "Идеально",
                4: "Правильно, с небольшим колебанием",
                3: "Правильно, но с трудом",
                2: "Неправильно, но слово знакомо",
                1: "Неправильно, слово почти незнакомо",
                0: "Полный провал"
            }
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка получения слова" });
    }
};

// Получить следующий вопрос по порядку
export const getSequentialQuizQuestion = async (req, res) => {
    try {
        const now = new Date();
        const offset = parseInt(req.query.offset) || 0;

        if (offset === 0 || !req.session.dueWordIds) {
            const dueWords = await WordModel.find({
                student: req.userId,
                nextReviewDate: { $lte: now }
            }).sort({ createdAt: 1 });

            req.session.dueWordIds = dueWords.map(w => w._id.toString());
            req.session.totalDue = dueWords.length;
        }

        const { dueWordIds, totalDue } = req.session;

        if (offset >= dueWordIds.length) {
            req.session.dueWordIds = null;
            return res.status(400).json({ message: "Тренировка завершена" });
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
            totalDue,
            currentIndex: offset + 1
        });

    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка формирования вопроса" });
    }
};

// Получить слово для тренировки (с вариантами ответа) из due слов
export const getQuizQuestion = async (req, res) => {
    try {
        const now = new Date();

        const dueWords = await WordModel.find({
            student: req.userId,
            nextReviewDate: { $lte: now }
        });

        if (dueWords.length === 0) {
            return res.status(400).json({ message: "Сегодня нет слов для повторения" });
        }

        const randomIndex = Math.floor(Math.random() * dueWords.length);
        const correctWord = dueWords[randomIndex];

        const otherWords = dueWords.filter((_, idx) => idx !== randomIndex);
        const distractors = otherWords.sort(() => 0.5 - Math.random()).slice(0, 3);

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
            currentIndex: randomIndex + 1
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка формирования вопроса" });
    }
};

// Проверка ответа и обработка оценки
export const checkQuizAnswer = async (req, res) => {
    try {
        const { wordId, selectedOption, rating } = req.body;
        const word = await WordModel.findOne({ _id: wordId, student: req.userId });
        if (!word) {
            return res.status(404).json({ message: "Слово не найдено" });
        }

        const isCorrect = (word.english === selectedOption);
        // Если ответ неправильный, устанавливаем rating = 0
        let finalRating = rating;
        if (!isCorrect) {
            finalRating = 0;
        }

        const { newRepetitions, newInterval, newEasinessFactor } = sm2(
            finalRating,
            word.repetitions,
            word.interval,
            word.easinessFactor
        );

        const nextDate = new Date();
        nextDate.setDate(nextDate.getDate() + newInterval);

        word.repetitions = newRepetitions;
        word.interval = newInterval;
        word.easinessFactor = newEasinessFactor;
        word.nextReviewDate = nextDate;

        if (newRepetitions >= 5 && newInterval > 30) {
            word.status = 'learned';
        }

        await word.save();

        res.json({
            isCorrect,
            correctAnswer: word.english,
            needRating: isCorrect
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка проверки ответа" });
    }
};

export const submitAnswer = async (req, res) => {
    try {
        const { wordId } = req.params;
        const { rating } = req.body;

        if (rating === undefined || rating < 0 || rating > 5) {
            return res.status(400).json({ message: "Оценка должна быть от 0 до 5" });
        }

        const word = await WordModel.findOne({ _id: wordId, student: req.userId });
        if (!word) {
            return res.status(404).json({ message: "Слово не найдено" });
        }

        const { repetitions, interval, easinessFactor } = word;

        const { newRepetitions, newInterval, newEasinessFactor } = sm2(
            rating,
            repetitions,
            interval,
            easinessFactor
        );

        const nextDate = new Date();
        nextDate.setDate(nextDate.getDate() + newInterval);

        word.repetitions = newRepetitions;
        word.interval = newInterval;
        word.easinessFactor = newEasinessFactor;
        word.nextReviewDate = nextDate;

        if (newRepetitions >= 5 && newInterval > 30) {
            word.status = 'learned';
        }

        await word.save();

        const updatedWord = await word.populate('category', 'name');

        res.json({
            message: "Ответ принят",
            word: updatedWord,
            nextReviewDate: updatedWord.nextReviewDate
        });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка обработки ответа" });
    }
};

export const getTrainingStats = async (req, res) => {
    try {
        const now = new Date();
        const dueToday = await WordModel.countDocuments({
            student: req.userId,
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