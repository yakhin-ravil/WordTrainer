import GroupModel from "../models/Group.js";
import UserModel from "../models/User.js";

export const create = async (req, res) => {
    try {
        if (req.role !== 'teacher') {
            return res.status(403).json({ message: "Только учитель может создавать группы" });
        }

        const doc = new GroupModel({
            name: req.body.name,
            teacher: req.userId,
        });

        const group = await doc.save();
        res.json(group);
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Не удалось создать группу" });
    }
};

export const updateGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const { name } = req.body;
    const group = await GroupModel.findOne({ _id: groupId, teacher: req.userId });
    if (!group) {
      return res.status(404).json({ message: "Группа не найдена" });
    }
    group.name = name;
    await group.save();
    res.json(group);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Не удалось обновить группу" });
  }
};

export const deleteGroup = async (req, res) => {
  try {
    const { groupId } = req.params;
    const group = await GroupModel.findOne({ _id: groupId, teacher: req.userId });
    if (!group) {
      return res.status(404).json({ message: "Группа не найдена" });
    }

    await UserModel.updateMany({ group: groupId }, { $set: { group: null } });

    await group.deleteOne();
    res.json({ message: "Группа удалена" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Не удалось удалить группу" });
  }
};

export const getMyGroups = async (req, res) => {
    try {
        const groups = await GroupModel.find({ teacher: req.userId });
        res.json(groups);
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Не удалось получить группы" });
    }
};

export const addStudent = async (req, res) => {
    try {
        const { groupId } = req.params;
        const { email } = req.body;

        const group = await GroupModel.findOne({ _id: groupId, teacher: req.userId });
        if (!group) {
            return res.status(404).json({ message: "Группа не найдена или доступ запрещён" });
        }

        const student = await UserModel.findOne({ email, role: 'student' });
        if (!student) {
            return res.status(404).json({ message: "Ученик с таким email не найден" });
        }

        if (student.group) {
            return res.status(400).json({ message: "Ученик уже состоит в группе" });
        }

        student.group = group._id;
        await student.save();

        res.json({ message: "Ученик добавлен в группу", student: { _id: student._id, fullName: student.fullName, email: student.email } });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Ошибка при добавлении ученика" });
    }
};

export const getGroupStudents = async (req, res) => {
    try {
        const { groupId } = req.params;

        const group = await GroupModel.findOne({ _id: groupId, teacher: req.userId });
        if (!group) {
            return res.status(404).json({ message: "Группа не найдена" });
        }

        const students = await UserModel.find({ group: groupId, role: 'student' }).select('-passwordHash');
        res.json(students);
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Ошибка при получении списка учеников" });
    }
};

export const removeStudent = async (req, res) => {
    try {
        const { groupId, studentId } = req.params;

        const group = await GroupModel.findOne({ _id: groupId, teacher: req.userId });
        if (!group) {
            return res.status(404).json({ message: "Группа не найдена" });
        }

        const student = await UserModel.findOne({ _id: studentId, role: 'student', group: groupId });
        if (!student) {
            return res.status(404).json({ message: "Ученик не найден в этой группе" });
        }

        student.group = null;
        await student.save();

        res.json({ message: "Ученик удалён из группы" });
    } catch (err) {
        console.log(err);
        res.status(500).json({ message: "Ошибка при удалении ученика" });
    }
};