import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
} from "sequelize";
import sequelize from "../../config/connection.js";

export type UserRole = "FARMER" | "TECHNICIAN" | "ADMIN";

export class User extends Model<
  InferAttributes<User>,
  InferCreationAttributes<User>
> {
  declare id: CreationOptional<string>;
  declare role: UserRole;
  declare name: string;
  declare email: string;
  declare passwordHash: CreationOptional<string | null>;
  declare phone: CreationOptional<string | null>;
  declare phoneVerifiedAt: CreationOptional<Date | null>;
  declare avatarUrl: CreationOptional<string | null>;
  declare isActive: CreationOptional<boolean>;
  declare createdAt: CreationOptional<Date>;
  declare updatedAt: CreationOptional<Date>;
}

User.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    role: {
      type: DataTypes.ENUM("FARMER", "TECHNICIAN", "ADMIN"),
      allowNull: false,
    },
    name: {
      type: DataTypes.STRING(150),
      allowNull: false,
    },
    email: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
        isGmailOnly(value: string) {
          if (!value.toLowerCase().endsWith("@gmail.com")) {
            throw new Error("Only @gmail.com email addresses are allowed.");
          }
        },
      },
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: "password_hash",
    },
    phone: {
      type: DataTypes.STRING(24),
      allowNull: true,
      unique: true,
    },
    phoneVerifiedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "phone_verified_at",
    },
    avatarUrl: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: "avatar_url",
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: "is_active",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "created_at",
    },
    updatedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "updated_at",
    },
  },
  {
    sequelize,
    tableName: "users",
    underscored: true,
    timestamps: true,
  }
);
