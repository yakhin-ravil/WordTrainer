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
    nextReviewDate: { type: Date, default: Date.now },
    status: { type: String, enum: ['learning', 'learned'], default: 'learning' }
}, { timestamps: true });

WordSchema.index({ english: 1, russian: 1, student: 1 }, { unique: true });
export default mongoose.model('Word', WordSchema);