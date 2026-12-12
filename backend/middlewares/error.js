export const errorHandler = (err, req, res, next) => {
  console.error(err.message);
  const status = err.status || (err.code === '23505' ? 409 : err.code === '23503' ? 400 : 500);
  const message =
    err.constraint === 'one_maintainer_per_residence' ? 'This residence already has a maintenance person. Choose another residence.' :
    err.code === '23505' ? 'An account or record with these details already exists' :
    err.code === '23503' ? 'Referenced record does not exist' :
    status === 500 ? 'Server error' : err.message;
  res.status(status).json({ success: false, message });
};

export const httpError = (status, message) =>
  Object.assign(new Error(message), { status });

