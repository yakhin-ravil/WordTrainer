import mongoose from "mongoose";

const ScheduleSchema = new mongoose.Schema({
    group: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Group',
        required: true,
    },
    date: {
        type: Date,
        required: true,
    },
    lessonNumber: {
        type: Number,
        required: true,
    },
    time: {
        type: String,
        required: true,
    },
    title: {
        type: String,
        required: true,
    }
}, { timestamps: true });

ScheduleSchema.index({ group: 1, date: 1, lessonNumber: 1 });

export default mongoose.model('Schedule', ScheduleSchema);