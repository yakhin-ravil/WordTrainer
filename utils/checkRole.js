export const checkTeacher = (req, res, next) => {
  if (req.role !== 'teacher') {
    return res.status(403).json({ message: "Доступно только учителю" });
  }
  next();
};

export const checkStudent = (req, res, next) => {
  if (req.role !== 'student') {
    return res.status(403).json({ message: "Доступно только ученику" });
  }
  next();
};