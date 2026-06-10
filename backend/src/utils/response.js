function success(res, data, message = "Success") {
  return res.json({ success: true, message, data });
}

function error(res, message = "Something went wrong", statusCode = 500) {
  return res.status(statusCode).json({ success: false, message });
}

module.exports = { success, error };
