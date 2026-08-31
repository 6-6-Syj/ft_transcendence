/*
  Warnings:

  - Added the required column `activeColor` to the `Game` table without a default value. This is not possible if the table is not empty.
  - Added the required column `blackTimeMs` to the `Game` table without a default value. This is not possible if the table is not empty.
  - Added the required column `initialTimeSecs` to the `Game` table without a default value. This is not possible if the table is not empty.
  - Added the required column `turnStartedAt` to the `Game` table without a default value. This is not possible if the table is not empty.
  - Added the required column `updatedAt` to the `Game` table without a default value. This is not possible if the table is not empty.
  - Added the required column `whiteTimeMs` to the `Game` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "Color" AS ENUM ('WHITE', 'BLACK');

-- CreateEnum
CREATE TYPE "GameStatus" AS ENUM ('ACTIVE', 'WHITE_DISCONNECTED', 'BLACK_DISCONNECTED', 'ABANDONED', 'FINISHED');

-- AlterTable
ALTER TABLE "Game" ADD COLUMN     "activeColor" "Color" NOT NULL,
ADD COLUMN     "blackDisconnectedAt" TIMESTAMP(3),
ADD COLUMN     "blackTimeMs" INTEGER NOT NULL,
ADD COLUMN     "forfeitAt" TIMESTAMP(3),
ADD COLUMN     "gracePeriodSecs" INTEGER NOT NULL DEFAULT 30,
ADD COLUMN     "incrementMs" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "initialTimeSecs" INTEGER NOT NULL,
ADD COLUMN     "status" "GameStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "turnStartedAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL,
ADD COLUMN     "whiteDisconnectedAt" TIMESTAMP(3),
ADD COLUMN     "whiteTimeMs" INTEGER NOT NULL;
