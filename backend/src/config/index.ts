import sequelize from "./connection.js";

const connectionDB = async (): Promise<void> => {
  await sequelize.authenticate();
  console.log("Database connected successfully");
};

export { connectionDB, sequelize };
