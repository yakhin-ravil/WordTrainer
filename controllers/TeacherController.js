import UserModel from "../models/User.js";
import WordModel from "../models/Word.js";

export const getGroupStudentsStats = async (req, res) => {
  try {
    const { groupId } = req.params;

    const students = await UserModel.find({ group: groupId, role: 'student' })
      .select('_id fullName email');

    if (!students.length) {
      return res.json([]);
    }

    const result = await Promise.all(students.map(async (student) => {
      const now = new Date();
      
      const stats = await WordModel.aggregate([
        { $match: { student: student._id } },
        { $group: {
            _id: null,
            totalWords: { $sum: 1 },
            learning: { $sum: { $cond: [{ $eq: ["$status", "learning"] }, 1, 0] } },
            learned: { $sum: { $cond: [{ $eq: ["$status", "learned"] }, 1, 0] } },
            dueToday: { $sum: { $cond: [{ $lte: ["$nextReviewDate", now] }, 1, 0] } }
          }
        }
      ]);

      return {
        studentId: student._id,
        fullName: student.fullName,
        email: student.email,
        stats: stats[0] || { totalWords: 0, learning: 0, learned: 0, dueToday: 0 }
      };
    }));

    res.json(result);
  } catch (err) {
    console.error('Ошибка в getGroupStudentsStats:', err);
    res.status(500).json({ message: "Ошибка получения статистики группы" });
  }
};

export const getStudentDetailedStats = async (req, res) => {
  try {
    const { studentId } = req.params;

    const student = await UserModel.findById(studentId)
      .populate('group', 'name')
      .select('fullName email group');

    if (!student || student.role !== 'student') {
      return res.status(404).json({ message: "Ученик не найден" });
    }

    const now = new Date();

    const totalWords = await WordModel.countDocuments({ student: studentId });
    const learning = await WordModel.countDocuments({ student: studentId, status: 'learning' });
    const learned = await WordModel.countDocuments({ student: studentId, status: 'learned' });
    const dueToday = await WordModel.countDocuments({
      student: studentId,
      nextReviewDate: { $lte: now }
    });

    const byCategory = await WordModel.aggregate([
      { $match: { student: studentId } },
      { $group: {
          _id: "$category",
          total: { $sum: 1 },
          learning: { $sum: { $cond: [{ $eq: ["$status", "learning"] }, 1, 0] } },
          learned: { $sum: { $cond: [{ $eq: ["$status", "learned"] }, 1, 0] } },
          dueToday: { $sum: { $cond: [{ $lte: ["$nextReviewDate", now] }, 1, 0] } }
        }
      },
      { $lookup: {
          from: "categories",
          localField: "_id",
          foreignField: "_id",
          as: "cat"
        }
      },
      { $unwind: "$cat" },
      { $project: {
          category: "$cat.name",
          total: 1,
          learning: 1,
          learned: 1,
          dueToday: 1
        }
      }
    ]);

    res.json({
      student: {
        fullName: student.fullName,
        email: student.email,
        group: student.group?.name || "Без группы"
      },
      stats: {
        totalWords,
        learning,
        learned,
        dueToday,
        byCategory
      }
    });
  } catch (err) {
    console.error('Ошибка в getStudentDetailedStats:', err);
    res.status(500).json({ message: "Ошибка получения детальной статистики" });
  }
};