import nodemailer from 'nodemailer';
import dotenv from 'dotenv';
dotenv.config();

const transporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 465,
  secure: true,
  auth: {
    user: process.env.EMAIL_USER,
    pass: process.env.EMAIL_PASS
  },
  tls: {
    rejectUnauthorized: false 
  }
});

/**
 * @param {string} to
 * @param {string} name
 * @param {number} dueToday
 */
export async function sendReminderEmail(to, name, dueToday) {
  const mailOptions = {
    from: '"WordTrainer" <noreply@wordtrainer.com>',
    to,
    subject: 'Напоминание о тренировке',
    html: `
      <h2>Здравствуйте, ${name}!</h2>
      <p>У вас такое количество слов, которые нужно повторить сегодня: <strong>${dueToday}</strong>.</p>
      <p>Перейдите в приложение, чтобы начать тренировку.</p>
      <a href="http://localhost:3000/training/quiz">Перейти к тренировке</a>
    `
  };
  
  try {
    await transporter.sendMail(mailOptions);
    console.log(`Reminder email sent to ${to}`);
  } catch (error) {
    console.error('Error sending email:', error);
  }
}