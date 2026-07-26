module.exports = (req, res) =>
  res.error({
    statusCode: 404,
    message: "Route not found"
  });
