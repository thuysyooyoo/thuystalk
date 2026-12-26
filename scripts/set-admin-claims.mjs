import fs from "node:fs";
import path from "node:path";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";

const DEFAULT_ADMIN_EMAILS = [
  "thuystalk.official@gmail.com",
  "thuyn.bic@gmail.com",
];

const VALID_ROLES = new Set(["admin", "assistant"]);

function printHelp() {
  console.log(`
Huong dan cap quyen Custom Claims cho he thong quan tri ThuysTalk (/admin):

  1) Cap quyen Quan tri vien (Admin - mac dinh):
     npm run set-admin -- email@gmail.com
     (neu khong truyen email se cap cho danh sach Admin mac dinh)

  2) Cap quyen Tro ly noi dung (Assistant):
     npm run set-admin -- --role assistant troly@gmail.com
     hoac:
     npm run set-role -- --role assistant troly@gmail.com

  3) Tuy chon:
     --role <admin|assistant>   Vai tro can gan (mac dinh: admin)
     --help, -h                 Hien thi huong dan nay

Luu y bao mat:
  - Script luon thu hoi refresh token (revokeRefreshTokens) sau khi doi vai tro.
  - Nguoi dung can dang xuat va dang nhap lai tai /admin/login de nhan quyen moi.
`.trim());
}

function parseCliArgs(argv) {
  let role = "admin";
  let showHelp = false;
  const emails = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = (argv[i] || "").trim();
    if (!arg) continue;

    if (arg === "--help" || arg === "-h") {
      showHelp = true;
      continue;
    }

    if (arg === "--role") {
      const next = (argv[i + 1] || "").trim().toLowerCase();
      if (!next) {
        return { error: "Thieu gia tri sau co --role (chi chap nhan: admin hoac assistant)." };
      }
      role = next;
      i += 1;
      continue;
    }

    if (arg.startsWith("--role=")) {
      role = arg.slice("--role=".length).trim().toLowerCase();
      continue;
    }

    if (arg.startsWith("-")) {
      return { error: `Co khong hop le: ${arg}. Dung --help de xem huong dan.` };
    }

    emails.push(arg.toLowerCase());
  }

  if (!VALID_ROLES.has(role)) {
    return {
      error: `Vai tro khong hop le: "${role}". Chi chap nhan "admin" hoac "assistant".`,
    };
  }

  return { role, emails, showHelp };
}

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

async function main() {
  const parsed = parseCliArgs(process.argv.slice(2));
  if (parsed.error) {
    console.error(`[ERROR] ${parsed.error}`);
    printHelp();
    process.exit(1);
  }

  if (parsed.showHelp) {
    printHelp();
    process.exit(0);
  }

  if (parsed.role === "assistant" && parsed.emails.length === 0) {
    console.error(
      "[ERROR] Khi gan vai tro --role assistant bat buoc phai truyen it nhat 1 email (VD: npm run set-admin -- --role assistant troly@gmail.com)."
    );
    process.exit(1);
  }

  loadEnvLocal();

  const projectId = (process.env.FIREBASE_PROJECT_ID || "").trim();
  const clientEmail = (process.env.FIREBASE_CLIENT_EMAIL || "").trim();
  const privateKey = (process.env.FIREBASE_PRIVATE_KEY || "")
    .replace(/\\n/g, "\n")
    .trim();

  if (!projectId || !clientEmail || !privateKey) {
    console.error(
      "Thieu cau hinh FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY trong .env.local hoac bien moi truong."
    );
    process.exit(1);
  }

  if (!getApps().length) {
    initializeApp({
      credential: cert({ projectId, clientEmail, privateKey }),
    });
  }

  const targets =
    parsed.emails.length > 0 ? parsed.emails : DEFAULT_ADMIN_EMAILS;

  const auth = getAuth();
  let hadError = false;

  for (const email of targets) {
    try {
      const user = await auth.getUserByEmail(email);
      const existing = user.customClaims || {};
      const nextClaims =
        parsed.role === "admin"
          ? { ...existing, role: "admin", admin: true }
          : { ...existing, role: "assistant", admin: false };

      await auth.setCustomUserClaims(user.uid, nextClaims);
      // Thu hoi refresh token cu de phien moi bat buoc lay Custom Claim moi
      await auth.revokeRefreshTokens(user.uid);
      console.log(
        `[OK] Da cap Custom Claim role="${parsed.role}" cho: ${email} (uid=${user.uid})`
      );
    } catch (err) {
      hadError = true;
      const code = err?.code || "unknown-error";
      console.error(`[FAIL] Khong the cap quyen cho ${email}: ${code}`);
    }
  }

  process.exit(hadError ? 1 : 0);
}

main();
