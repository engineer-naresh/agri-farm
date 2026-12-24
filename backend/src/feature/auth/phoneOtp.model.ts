import {
  DataTypes,
  Model,
  type CreationOptional,
  type InferAttributes,
  type InferCreationAttributes,
} from "sequelize";
import sequelize from "../../config/connection.js";

export class PhoneOtp extends Model<
  InferAttributes<PhoneOtp>,
  InferCreationAttributes<PhoneOtp>
> {
  declare id: CreationOptional<string>;
  declare userId: string;
  declare phone: string;
  declare codeHash: string;
  declare purpose: string;
  declare expiresAt: Date;
  declare consumedAt: CreationOptional<Date | null>;
  declare attemptCount: CreationOptional<number>;
  declare createdAt: CreationOptional<Date>;
}

PhoneOtp.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: "user_id",
    },
    phone: {
      type: DataTypes.STRING(24),
      allowNull: false,
    },
    codeHash: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: "code_hash",
    },
    purpose: {
      type: DataTypes.STRING(40),
      allowNull: false,
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "expires_at",
    },
    consumedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: "consumed_at",
    },
    attemptCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: "attempt_count",
    },
    createdAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: "created_at",
    },
  },
  {
    sequelize,
    tableName: "phone_otps",
    underscored: true,
    timestamps: true,
    updatedAt: false,
  }
);
