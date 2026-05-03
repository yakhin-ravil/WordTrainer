import CategoryModel from "../models/Category.js";
import WordModel from "../models/Word.js";

export const create = async (req, res) => {
    try {
        const { name } = req.body;

        const existing = await CategoryModel.findOne({ 
            name: { $regex: new RegExp(`^${name}$`, 'i') }, 
            student: req.userId 
        });

        if (existing) {
            return res.status(400).json({ message: "Категория с таким именем уже существует" });
        }
        const category = new CategoryModel({
            name,
            student: req.userId,
        });
        await category.save();
        res.json(category);
    } catch (err) {
        console.error(err);
        if (err.code === 11000) {
            return res.status(400).json({ message: "Такая категория уже существует" });
        }
        res.status(500).json({ message: "Не удалось создать категорию" });
    }
};

export const getAll = async (req, res) => {
    try {
        const categories = await CategoryModel.find({ student: req.userId }).sort({ _id: -1 }).exec();
        res.json(categories);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Не удалось получить категории" });
    }
};

export const update = async (req, res) => {
    try {
        const { categoryId } = req.params;
        const { name } = req.body;

        const category = await CategoryModel.findOne({ _id: categoryId, student: req.userId });
        if (!category) {
            return res.status(404).json({ message: "Категория не найдена" });
        }

        if (name.toLowerCase() !== category.name.toLowerCase()) {
            const existing = await CategoryModel.findOne({ 
                name: { $regex: new RegExp(`^${name}$`, 'i') }, 
                student: req.userId 
            });
            if (existing) {
                return res.status(400).json({ message: "Категория с таким именем уже существует" });
            }
        }

        category.name = name;
        await category.save();
        res.json(category);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Не удалось обновить категорию" });
    }
};

export const remove = async (req, res) => {
    try {
        const { categoryId } = req.params;

        const category = await CategoryModel.findOne({ _id: categoryId, student: req.userId });
        if (!category) {
            return res.status(404).json({ message: "Категория не найдена" });
        }

        await WordModel.deleteMany({ category: categoryId, student: req.userId });
        await category.deleteOne();

        res.json({ message: "Категория и все её слова удалены" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Не удалось удалить категорию" });
    }
};