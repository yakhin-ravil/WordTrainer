import ScheduleModel from "../models/Schedule.js";
import GroupModel from "../models/Group.js";
import UserModel from "../models/User.js";

export const addLesson = async (req, res) => {
    try {
        const { groupId } = req.params;
        const { date, lessonNumber, time, title } = req.body;

        const group = await GroupModel.findOne({ _id: groupId, teacher: req.userId });
        if (!group) {
            return res.status(403).json({ message: "Нет доступа к группе" });
        }

        const doc = new ScheduleModel({
            group: groupId,
            date,
            lessonNumber,
            time,
            title
        });

        const lesson = await doc.save();
        res.json(lesson);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Не удалось добавить занятие" });
    }
};

export const getGroupSchedule = async (req, res) => {
    try {
        const { groupId } = req.params;
        
        const schedule = await ScheduleModel.find({ group: groupId }).sort({ date: 1, lessonNumber: 1 });
        res.json(schedule);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Не удалось получить расписание" });
    }
};

export const deleteLesson = async (req, res) => {
    try {
        const { lessonId } = req.params;
        await ScheduleModel.findByIdAndDelete(lessonId);
        res.json({ message: "Занятие удалено" });
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Ошибка при удалении занятия" });
    }
};
export const getMySchedule = async (req, res) => {
    try {
        const user = await UserModel.findById(req.userId);
        
        if (!user || !user.group) {
            return res.json([]);
        }

        const schedule = await ScheduleModel.find({ group: user.group }).sort({ date: 1, lessonNumber: 1 });
        res.json(schedule);
    } catch (err) {
        console.error(err);
        res.status(500).json({ message: "Не удалось загрузить расписание" });
    }
};