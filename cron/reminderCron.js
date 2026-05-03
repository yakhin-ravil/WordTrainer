import cron from 'node-cron';
import UserModel from '../models/User.js';
import WordModel from '../models/Word.js';
import { sendReminderEmail } from '../utils/emailService.js';

export const initReminders = () => {
    cron.schedule('* * * * *', async () => {
        console.log('--- Запуск ежедневной рассылки напоминаний ---');
        try {
            const students = await UserModel.find({ role: 'student' });
            const now = new Date();

            for (const student of students) {
                const dueToday = await WordModel.countDocuments({
                    student: student._id,
                    nextReviewDate: { $lte: now }
                });

                if (dueToday > 0) {
                    await sendReminderEmail(student.email, student.fullName, dueToday);
                    await new Promise(resolve => setTimeout(resolve, 1000));
                }
            }
            console.log('--- Рассылка завершена успешно ---');
        } catch (error) {
            console.error('Ошибка в работе cron-задачи:', error);
        }
    });
};