import mongoose from "mongoose";

const WordSchema = new mongoose.Schema({
    english: { type: String, required: true },
    russian: { type: String, required: true },
    category: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    student: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    // Поля для SM-2 алгоритма
    easinessFactor: { type: Number, default: 2.5 },
    interval: { type: Number, default: 0 }, // дней до следующего повторения
    repetitions: { type: Number, default: 0 }, // количество успешных повторений подряд

    // Поля для FSRS алгоритма
    stability: { type: Number, default: 0 },      // Стабильность памяти (S)
    difficulty: { type: Number, default: 0 },     // Трудность слова (D)
    lapses: { type: Number, default: 0 },         // Количество забываний
    state: { type: Number, default: 0 },          // Состояние: 0=New, 1=Learning, 2=Review, 3=Relearning
    lastReviewDate: { type: Date, default: null }, // Дата последнего фактического ответа

    nextReviewDate: { type: Date, default: Date.now },
    status: { type: String, enum: ['learning', 'learned'], default: 'learning' }
}, { timestamps: true });

WordSchema.index({ english: 1, russian: 1, student: 1 }, { unique: true });
export default mongoose.model('Word', WordSchema);