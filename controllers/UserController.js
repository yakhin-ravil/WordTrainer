import jwt from "jsonwebtoken";
import bcrypt from "bcrypt";
import { validationResult } from "express-validator";

import WordModel from '../models/Word.js';
import UserModel from "../models/User.js";

export const register = async (req, res) => {
    try {
        const errors = validationResult(req);
        if (!errors.isEmpty()) {
            return res.status(400).json(errors.array());
        }

        const password = req.body.password;
        const salt = await bcrypt.genSalt(10);
        const hash = await bcrypt.hash(password, salt);

        const doc = new UserModel({
            email: req.body.email,
            fullName: req.body.fullName,
            avatarUrl: req.body.avatarUrl,
            passwordHash: hash,
            role: req.body.role,
        });

        const user = await doc.save();

        const token = jwt.sign({
            _id: user._id,
            role: user.role,
        },
            'secret123',
            {
                expiresIn: '30d',
            }
        );

        const { passwordHash, ...userData } = user._doc;

        res.json({
            ...userData,
            token,

        });

    } catch (err) {
        console.log(err);
        res.status(500).json({
            message: "Не удалось зарегистрироваться",
        });
    }
};

export const login = async (req, res) => {
    try {
        const user = await UserModel.findOne({ email: req.body.email });
        if (!user) {
            return res.status(404).json({
                message: 'Пользователь не найден',
            });
        }
        const isValidPass = await bcrypt.compare(req.body.password, user._doc.passwordHash);

        if (!isValidPass) {
            return res.status(400).json({
                message: 'Неверный логин или пароль',
            });
        }

        const token = jwt.sign({
            _id: user._id,
            role: user.role,
        },
            'secret123',
            {
                expiresIn: '30d',
            }
        );

        const { passwordHash, ...userData } = user._doc;

        res.json({
            ...userData,
            token,

        });

    } catch (err) {
        console.log(err);
        res.status(500).json({
            message: "Не удалось авторизоваться",
        });
    }
};

export const getMe = async (req, res) => {
    try {
        const user = await UserModel.findById(req.userId).populate({
            path: 'group',
            populate: { path: 'teacher', select: 'fullName' }
        });

        if (!user) {
            return res.status(404).json({
                message: "Пользователь не найден",
            });
        }

        const totalWords = await WordModel.countDocuments({ student: req.userId });

        const learnedWords = await WordModel.countDocuments({
            student: req.userId,
            status: 'learned'
        });

        const toRepeatToday = await WordModel.countDocuments({
            student: req.userId,
            status: 'learning',
            nextReviewDate: { $lte: new Date() }
        });

        let groupStudentsCount = 0;
        if (user.group) {
            groupStudentsCount = await UserModel.countDocuments({ group: user.group._id });
        }

        const { passwordHash, ...userData } = user._doc;

        res.json({
            ...userData,
            totalWords,
            learnedWords,
            toRepeatToday,
            groupStudentsCount: groupStudentsCount > 0 ? groupStudentsCount : 0
        });
    } catch (err) {
        console.log(err);
        res.status(500).json({
            message: "Нет доступа",
        });
    }
};

// Функция для обновления настроек интервальных повторений (SM-2 / FSRS)
export const updateSettings = async (req, res) => {
    try {
        const { activeAlgorithm, desiredRetention } = req.body;

        const user = await UserModel.findById(req.userId);
        if (!user) {
            return res.status(404).json({ message: "Пользователь не найден" });
        }

        if (activeAlgorithm) {
            user.algorithm = activeAlgorithm;
        }
        if (desiredRetention) {
            user.desiredRetention = desiredRetention;
        }

        await user.save();

        res.json({ 
            message: "Настройки успешно обновлены",
            algorithm: user.algorithm,
            desiredRetention: user.desiredRetention
        });
    } catch (err) {
        console.error('Ошибка в updateSettings:', err);
        res.status(500).json({ message: "Не удалось обновить настройки" });
    }
};