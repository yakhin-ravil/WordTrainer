import dns from 'dns';
dns.setServers(['8.8.8.8', '8.8.4.4']);

import express from "express";
import mongoose from "mongoose";
import session from 'express-session';

import { registerValidation, loginValidation } from "./validations.js";

import checkAuth from "./utils/checkAuth.js";
import { checkTeacher } from "./utils/checkRole.js";
import { checkStudent } from "./utils/checkRole.js";

import * as UserController from "./controllers/UserController.js";
import * as GroupController from "./controllers/GroupController.js";
import * as CategoryController from "./controllers/CategoryController.js";
import * as WordController from "./controllers/WordController.js";
import * as TrainingController from "./controllers/TrainingController.js";
import * as TeacherController from "./controllers/TeacherController.js";
import * as ScheduleController from './controllers/ScheduleController.js';

const options = {
    family: 4,                
    serverSelectionTimeoutMS: 5000, 
    connectTimeoutMS: 10000,        
};

mongoose
    .connect('mongodb+srv://admin:DZNrbjaXLbjuBFHh@cluster0.n8jg8mf.mongodb.net/WordTrainer_db', options)
    .then(async () => {
        console.log('DB ok');
        await mongoose.connection.db.admin().command({ ping: 1 });
        console.log('✅ Пинг успешен — соединение активно!');
    })
    .catch((err) => console.log('DB error', err));

mongoose.connection.on('error', err => {
    console.error('Ошибка Mongoose:', err);
});

const app = express();

app.use(session({
    secret: 'wordtrainer-secret-key',
    resave: false,
    saveUninitialized: true,
    cookie: { secure: false }
}));

app.set('view engine', 'ejs');
app.set('views', './views');

app.use(express.static('public'));

app.use(express.json());

app.post('/auth/login', loginValidation, UserController.login);
app.post('/auth/register', registerValidation, UserController.register);
app.get('/auth/me', checkAuth, UserController.getMe);

// Маршруты для групп (только учитель)
app.post('/groups', checkAuth, checkTeacher, GroupController.create);
app.get('/groups', checkAuth, checkTeacher, GroupController.getMyGroups);
app.post('/groups/:groupId/students', checkAuth, checkTeacher, GroupController.addStudent);
app.get('/groups/:groupId/students', checkAuth, checkTeacher, GroupController.getGroupStudents);
app.delete('/groups/:groupId/students/:studentId', checkAuth, checkTeacher, GroupController.removeStudent);
app.patch('/groups/:groupId', checkAuth, checkTeacher, GroupController.updateGroup);
app.delete('/groups/:groupId', checkAuth, checkTeacher, GroupController.deleteGroup);

// Категории
app.get('/categories', checkAuth, CategoryController.getAll);

// Слова (только ученик)
app.post('/words/preview', checkAuth, checkStudent, WordController.previewTranslation);

app.post('/words', checkAuth, checkStudent, WordController.addWord);
app.get('/words', checkAuth, checkStudent, WordController.getMyWords);
app.patch('/words/:wordId', checkAuth, checkStudent, WordController.updateWord);
app.delete('/words/:wordId', checkAuth, checkStudent, WordController.deleteWord);

app.post('/categories', checkAuth, checkStudent, CategoryController.create);
app.patch('/categories/:categoryId', checkAuth, checkStudent, CategoryController.update);
app.delete('/categories/:categoryId', checkAuth, checkStudent, CategoryController.remove);

// Маршруты для тренировок (только ученик)
app.get('/training/next', checkAuth, checkStudent, TrainingController.getNextWord);
app.post('/training/answer/:wordId', checkAuth, checkStudent, TrainingController.submitAnswer);
app.get('/training/stats', checkAuth, checkStudent, TrainingController.getTrainingStats);

app.get('/training/quiz/question', checkAuth, checkStudent, TrainingController.getSequentialQuizQuestion);
app.post('/training/quiz/check', checkAuth, checkStudent, TrainingController.checkQuizAnswer);
app.get('/training/quiz', (req, res) => {
    res.render('training-quiz');
});

app.post('/training/reschedule', checkAuth, checkStudent, TrainingController.rescheduleCards);
app.post('/student/settings', checkAuth, checkStudent, UserController.updateSettings);

// Маршруты для кроссвордов
app.get('/training/crossword', (req, res) => {
    res.render('training-crossword');
});
app.get('/training/crossword/data', checkAuth, checkStudent, TrainingController.getCrosswordData);

// Статистика для учителя
app.get('/teacher/group/:groupId/students', checkAuth, checkTeacher, TeacherController.getGroupStudentsStats);
app.get('/teacher/student/:studentId/stats', checkAuth, checkTeacher, TeacherController.getStudentDetailedStats);
app.get('/teacher/profile', (req, res) => {
    res.render('teacher/profile'); 
});

// Маршруты для расписания
app.post('/groups/:groupId/schedule', checkAuth, ScheduleController.addLesson);
app.get('/groups/:groupId/schedule', checkAuth, ScheduleController.getGroupSchedule);
app.delete('/schedule/:lessonId', checkAuth, ScheduleController.deleteLesson);

app.get('/teacher/group/:groupId/schedule', (req, res) => {
    res.render('teacher/schedule', { groupId: req.params.groupId });
});

app.get('/student/my-schedule', checkAuth, ScheduleController.getMySchedule);
app.get('/student/schedule', (req, res) => {
    res.render('student-schedule'); 
});

app.get('/', (req, res) => {
  res.redirect('/login');
});

app.get('/login', (req, res) => {
  res.render('login');
});

app.get('/register', (req, res) => {
  res.render('register');
});

app.get('/teacher/dashboard', (req, res) => {
  res.render('teacher/dashboard');
});

app.get('/student/dashboard', (req, res) => {
  res.render('student/dashboard');
});

app.get('/student/category', (req, res) => {
    res.render('student/category'); 
});

app.get('/student/profile', (req, res) => {
    res.render('student/profile'); 
});

app.get('/training', (req, res) => {
  res.render('training');
});

app.listen(3000, (err) => {
    if (err) return console.log(err);
    console.log('Server OK');

    //initReminders();
});