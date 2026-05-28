import WordModel from "../models/Word.js";
import CategoryModel from "../models/Category.js";
import { getDictionaryEntries } from '../utils/yandexDictionary.js';

export const previewTranslation = async (req, res) => {
    try {
        const { english } = req.body;
        if (!english) {
            return res.status(400).json({ message: "Не указано слово" });
        }
        
        const entries = await getDictionaryEntries(english);
        
        const formatted = entries.map(entry => ({
            text: entry.text,
            examples: entry.examples,
            partOfSpeech: entry.partOfSpeech
        }));
        
        res.json({ word: english, translations: formatted });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка получения вариантов перевода" });
    }
};

// Добавление слова
export const addWord = async (req, res) => {
    try {
        const { english, russian, categoryId } = req.body;
        const en = english.trim();
        const ru = russian.trim();

        const category = await CategoryModel.findById(categoryId);
        if (!category) return res.status(400).json({ message: "Категория не найдена" });

        // Проверка на дубликат ПАРЫ слово + перевод у этого юзера
        const existing = await WordModel.findOne({ 
            student: req.userId, 
            english: en, 
            russian: ru 
        }).populate('category', 'name');

        if (existing) {
            return res.status(400).json({ 
                message: `Эта пара уже добавлена в категорию "${existing.category.name}"` 
            });
        }
        
        const word = new WordModel({
            english: en,
            russian: ru,
            category: categoryId,
            student: req.userId
        });

        await word.save();
        res.json(await word.populate('category', 'name'));
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка при добавлении слова" });
    }
};

export const getMyWords = async (req, res) => {
    try {
        // Достаем sortBy из параметров запроса
        const { categoryId, status, search, sortBy } = req.query;
        const filter = { student: req.userId };
        
        if (categoryId) filter.category = categoryId;
        if (status) filter.status = status;

        if (search) {
            filter.$or = [
                { english: { $regex: search, $options: 'i' } },
                { russian: { $regex: search, $options: 'i' } }
            ];
        }

        // Логика сортировки
        let sortConfig = { createdAt: -1 }; // По умолчанию: сначала новые
        
        if (sortBy === 'oldest') {
            sortConfig = { createdAt: 1 }; // Сначала старые
        } else if (sortBy === 'alphabet') {
            sortConfig = { english: 1 }; // По алфавиту (A-Z)
        }

        const query = WordModel.find(filter)
            .populate('category', 'name')
            .sort(sortConfig);

        // Ограничим выдачу 20 словами ТОЛЬКО если мы не внутри конкретной категории 
        // (чтобы при сортировке по алфавиту внутри категории выводились все слова)
        if (!categoryId) {
            query.limit(20);
        }

        const words = await query.exec();
        res.json(words);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка получения слов" });
    }
};

// Обновление слова
export const updateWord = async (req, res) => {
    try {
        const { wordId } = req.params;
        const { english, russian, categoryId, status } = req.body;

        const word = await WordModel.findOne({ _id: wordId, student: req.userId });
        if (!word) return res.status(404).json({ message: "Слово не найдено" });

        if (english || russian) {
            const checkEn = (english || word.english).trim();
            const checkRu = (russian || word.russian).trim();

            const duplicate = await WordModel.findOne({
                _id: { $ne: wordId },
                student: req.userId,
                english: checkEn,
                russian: checkRu
            });

            if (duplicate) return res.status(400).json({ message: "Такой перевод этого слова уже есть в словаре" });
            
            word.english = checkEn;
            word.russian = checkRu;
        }

        if (categoryId) word.category = categoryId;
        if (status) word.status = status;

        await word.save();
        res.json(await word.populate('category', 'name'));
    } catch (err) {
        res.status(500).json({ message: "Ошибка обновления" });
    }
};

// Удаление слова
export const deleteWord = async (req, res) => {
    try {
        const { wordId } = req.params;
        const result = await WordModel.deleteOne({ _id: wordId, student: req.userId });
        if (result.deletedCount === 0) {
            return res.status(404).json({ message: "Слово не найдено" });
        }
        res.json({ message: "Слово удалено" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка удаления слова" });
    }
};