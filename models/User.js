import mongoose from "mongoose";

const UserSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: true,
    },
    email: {
        type: String,
        required: true,
        unique: true,
    },
    passwordHash: {
        type: String,
        required: true,
    },
    avatarUrl: String,
    role: {
        type: String,
        enum: ['teacher', 'student'],
        required: true,
    },
    group: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Group',
        default: null,
    },
    algorithm: { type: String, enum: ['SM2', 'FSRS'], default: 'SM2' },
    desiredRetention: { type: Number, default: 0.90 }, // Желаемая вспоминаемость (90%)
    fsrsWeights: {
        type: [Number],
        default: [0.4, 0.6, 2.4, 5.8, 4.93, 0.94, 0.86, 0.01, 1.49, 0.14, 0.94, 2.18, 0.05, 0.34, 1.26, 0.29, 2.61]
    } // Стандартные веса FSRS v4
},
    {
        timestamps: true,
    },
);

export default mongoose.model('User', UserSchema);