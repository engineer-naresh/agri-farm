import type { Response } from "express";
import { QueryTypes } from "sequelize";
import { sequelize } from "../../config/index.js";
import type { AuthenticatedRequest } from "../../shared/auth.middleware.js";

const NEPAL_PHONE_REGEX = /^\+977-?\d{10}$/;

function normalizePhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.startsWith("977") && digits.length === 13) {
    return `+${digits}`;
  }
  if (digits.length === 10) {
    return `+977${digits}`;
  }
  return raw.replace(/\s+/g, "");
}

export async function getFarmerProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  try {
    const [row] = await sequelize.query<{
      id: string;
      name: string;
      email: string;
      phone: string | null;
      avatar_url: string | null;
      province: string | null;
      district: string | null;
      farm_size: string | null;
      farm_size_unit: string | null;
      updated_at: Date | null;
    }>(
      `
      SELECT
        u.id,
        u.name,
        u.email,
        u.phone,
        u.avatar_url,
        fp.province,
        fp.district,
        fp.farm_size::text AS farm_size,
        fp.farm_size_unit,
        COALESCE(fp.updated_at, u.updated_at) AS updated_at
      FROM users u
      LEFT JOIN farmer_profiles fp ON fp.user_id = u.id
      WHERE u.id = :userId
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    if (!row) {
      res.status(404).json({ message: "User not found." });
      return;
    }

    const farmerCrops = await sequelize.query<{ code: string; name: string }>(
      `
      SELECT c.code, c.name
      FROM farmer_crops fc
      JOIN crops c ON c.id = fc.crop_id
      WHERE fc.farmer_id = :userId
      ORDER BY c.name ASC
      `,
      { replacements: { userId }, type: QueryTypes.SELECT }
    );

    const cropOptions = await sequelize.query<{
      id: string;
      code: string;
      name: string;
      subject_type: string;
    }>(
      `
      SELECT id, code, name, subject_type::text AS subject_type
      FROM crops
      WHERE is_active = true AND subject_type = 'CROP'
      ORDER BY (code LIKE 'OTHER_%') ASC, name ASC
      `,
      { type: QueryTypes.SELECT }
    );

    res.status(200).json({
      profile: {
        id: row.id,
        fullName: row.name,
        email: row.email,
        phone: row.phone ?? "",
        avatarUrl: row.avatar_url,
        province: row.province ?? "",
        district: row.district ?? "",
        farmSize: row.farm_size ?? "",
        farmSizeUnit: row.farm_size_unit ?? "Kattha",
        crops: farmerCrops.map((c) => c.code),
        updatedAt: row.updated_at,
      },
      cropOptions: cropOptions.map((c) => ({
        id: c.id,
        code: c.code,
        name: c.name,
        subjectType: c.subject_type,
      })),
    });
  } catch (error) {
    console.error("Get farmer profile error:", error);
    res.status(500).json({ message: "Failed to load farmer profile." });
  }
}

export async function updateFarmerProfile(
  req: AuthenticatedRequest,
  res: Response
): Promise<void> {
  const userId = req.auth?.sub;
  if (!userId) {
    res.status(401).json({ message: "Authentication required." });
    return;
  }

  const body = req.body as
    | {
        fullName?: unknown;
        phone?: unknown;
        province?: unknown;
        district?: unknown;
        farmSize?: unknown;
        farmSizeUnit?: unknown;
        crops?: unknown;
        avatarUrl?: unknown;
      }
    | undefined;

  const fullName = typeof body?.fullName === "string" ? body.fullName.trim() : "";
  const rawPhone = typeof body?.phone === "string" ? body.phone.trim() : "";
  const province = typeof body?.province === "string" ? body.province.trim() : "";
  const district = typeof body?.district === "string" ? body.district.trim() : "";
  const farmSizeRaw =
    typeof body?.farmSize === "string"
      ? body.farmSize.trim()
      : typeof body?.farmSize === "number"
        ? String(body.farmSize)
        : "";
  const farmSizeUnit =
    typeof body?.farmSizeUnit === "string" && body.farmSizeUnit.trim()
      ? body.farmSizeUnit.trim()
      : "Kattha";
  const avatarUrl =
    typeof body?.avatarUrl === "string" ? body.avatarUrl : body?.avatarUrl === null ? null : undefined;
  const cropCodes = Array.isArray(body?.crops)
    ? Array.from(
        new Set(
          body.crops
            .filter((c): c is string => typeof c === "string")
            .map((c) => c.trim().toUpperCase())
            .filter(Boolean)
        )
      )
    : [];

  if (!fullName) {
    res.status(400).json({ message: "Full name is required." });
    return;
  }
  const compactPhone = rawPhone.replace(/\s+/g, "");
  if (!NEPAL_PHONE_REGEX.test(compactPhone)) {
    res.status(400).json({ message: "Enter a valid Nepal phone number (+977-XXXXXXXXXX)." });
    return;
  }
  if (!province || !district) {
    res.status(400).json({ message: "Province and district are required." });
    return;
  }

  let parsedFarmSize: number | null = null;
  if (farmSizeRaw) {
    parsedFarmSize = Number(farmSizeRaw);
    if (Number.isNaN(parsedFarmSize) || parsedFarmSize < 0) {
      res.status(400).json({ message: "Farm size must be a non-negative number." });
      return;
    }
  }

  const normalizedPhone = normalizePhone(compactPhone);

  const transaction = await sequelize.transaction();
  try {
    const [phoneConflict] = await sequelize.query<{ id: string }>(
      `SELECT id FROM users WHERE phone = :phone AND id <> :userId LIMIT 1`,
      {
        replacements: { phone: normalizedPhone, userId },
        type: QueryTypes.SELECT,
        transaction,
      }
    );
    if (phoneConflict) {
      await transaction.rollback();
      res.status(409).json({ message: "This phone number is already linked to another account." });
      return;
    }

    if (avatarUrl !== undefined) {
      await sequelize.query(
        `
        UPDATE users
        SET name = :fullName, phone = :phone, avatar_url = :avatarUrl, updated_at = NOW()
        WHERE id = :userId
        `,
        {
          replacements: { fullName, phone: normalizedPhone, avatarUrl, userId },
          transaction,
        }
      );
    } else {
      await sequelize.query(
        `
        UPDATE users
        SET name = :fullName, phone = :phone, updated_at = NOW()
        WHERE id = :userId
        `,
        {
          replacements: { fullName, phone: normalizedPhone, userId },
          transaction,
        }
      );
    }

    await sequelize.query(
      `
      INSERT INTO farmer_profiles (user_id, province, district, farm_size, farm_size_unit, created_at, updated_at)
      VALUES (:userId, :province, :district, :farmSize, :farmSizeUnit, NOW(), NOW())
      ON CONFLICT (user_id) DO UPDATE
      SET province = EXCLUDED.province,
          district = EXCLUDED.district,
          farm_size = EXCLUDED.farm_size,
          farm_size_unit = EXCLUDED.farm_size_unit,
          updated_at = NOW()
      `,
      {
        replacements: {
          userId,
          province,
          district,
          farmSize: parsedFarmSize,
          farmSizeUnit,
        },
        transaction,
      }
    );

    const missingCropCodes: string[] = [];
    await sequelize.query(
      `DELETE FROM farmer_crops WHERE farmer_id = :userId`,
      { replacements: { userId }, transaction }
    );

    if (cropCodes.length > 0) {
      const matchedCrops = await sequelize.query<{ id: string; code: string }>(
        `SELECT id, code FROM crops WHERE code IN (:codes) AND is_active = true`,
        {
          replacements: { codes: cropCodes },
          type: QueryTypes.SELECT,
          transaction,
        }
      );
      const matchedByCode = new Map(matchedCrops.map((c) => [c.code, c.id]));

      for (const code of cropCodes) {
        const cropId = matchedByCode.get(code);
        if (!cropId) {
          missingCropCodes.push(code);
          continue;
        }
        await sequelize.query(
          `
          INSERT INTO farmer_crops (farmer_id, crop_id, created_at)
          VALUES (:userId, :cropId, NOW())
          ON CONFLICT (farmer_id, crop_id) DO NOTHING
          `,
          { replacements: { userId, cropId }, transaction }
        );
      }
    }

    await transaction.commit();
    res.status(200).json({
      message: "Farmer profile saved.",
      missingCropCodes,
    });
  } catch (error) {
    await transaction.rollback();
    console.error("Update farmer profile error:", error);
    res.status(500).json({ message: "Failed to save farmer profile." });
  }
}
