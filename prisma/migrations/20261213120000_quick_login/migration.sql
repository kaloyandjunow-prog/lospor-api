-- Quick login on registered tablets (2026-12-11): name + PIN. Off unless a hospital switches it on in Status.
-- Only digests are stored: SHA-256 of a tablet secret and of its one-time pairing code, bcrypt of a PIN.
-- AlterTable
ALTER TABLE "AuthSession" ADD COLUMN     "quickLoginTabletId" TEXT;

-- CreateTable
CREATE TABLE "QuickLoginPolicy" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "pinLength" INTEGER NOT NULL DEFAULT 4,
    "maxAttempts" INTEGER NOT NULL DEFAULT 5,
    "passwordEveryDays" INTEGER NOT NULL DEFAULT 30,
    "recentDays" INTEGER NOT NULL DEFAULT 14,
    "idleLogoutMinutes" INTEGER,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "changedById" TEXT,

    CONSTRAINT "QuickLoginPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickLoginTablet" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "secretDigest" TEXT,
    "pairingCodeDigest" TEXT,
    "pairingExpiresAt" TIMESTAMP(3),
    "pairedAt" TIMESTAMP(3),
    "lastUsedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdById" TEXT,

    CONSTRAINT "QuickLoginTablet_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "QuickLoginTabletUser" (
    "tabletId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "lastLoginAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickLoginTabletUser_pkey" PRIMARY KEY ("tabletId","userId")
);

-- CreateTable
CREATE TABLE "QuickLoginPin" (
    "userId" TEXT NOT NULL,
    "pinHash" TEXT NOT NULL,
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedAt" TIMESTAMP(3),
    "passwordVerifiedAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "QuickLoginPin_pkey" PRIMARY KEY ("userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "QuickLoginTablet_secretDigest_key" ON "QuickLoginTablet"("secretDigest");

-- CreateIndex
CREATE UNIQUE INDEX "QuickLoginTablet_pairingCodeDigest_key" ON "QuickLoginTablet"("pairingCodeDigest");

-- CreateIndex
CREATE INDEX "QuickLoginTablet_revokedAt_idx" ON "QuickLoginTablet"("revokedAt");

-- CreateIndex
CREATE INDEX "QuickLoginTabletUser_tabletId_lastLoginAt_idx" ON "QuickLoginTabletUser"("tabletId", "lastLoginAt");

-- CreateIndex
CREATE INDEX "QuickLoginTabletUser_userId_idx" ON "QuickLoginTabletUser"("userId");

-- CreateIndex
CREATE INDEX "AuthSession_quickLoginTabletId_revokedAt_idx" ON "AuthSession"("quickLoginTabletId", "revokedAt");

-- AddForeignKey
ALTER TABLE "AuthSession" ADD CONSTRAINT "AuthSession_quickLoginTabletId_fkey" FOREIGN KEY ("quickLoginTabletId") REFERENCES "QuickLoginTablet"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickLoginTabletUser" ADD CONSTRAINT "QuickLoginTabletUser_tabletId_fkey" FOREIGN KEY ("tabletId") REFERENCES "QuickLoginTablet"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickLoginTabletUser" ADD CONSTRAINT "QuickLoginTabletUser_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "QuickLoginPin" ADD CONSTRAINT "QuickLoginPin_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- The ranges @lospor/core/quick-login accepts; the database refuses anything else.
ALTER TABLE "QuickLoginPolicy" ADD CONSTRAINT "QuickLoginPolicy_ranges_check" CHECK (
  "id" = 'local'
  AND "pinLength" IN (4, 6)
  AND "maxAttempts" BETWEEN 3 AND 10
  AND "passwordEveryDays" BETWEEN 1 AND 90
  AND "recentDays" BETWEEN 1 AND 60
  AND ("idleLogoutMinutes" IS NULL OR "idleLogoutMinutes" IN (15, 30, 60))
);
ALTER TABLE "QuickLoginPin" ADD CONSTRAINT "QuickLoginPin_failedAttempts_check" CHECK ("failedAttempts" >= 0);
