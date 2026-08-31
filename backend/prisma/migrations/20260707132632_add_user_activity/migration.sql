/*
  Warnings:

  - The `status` column on the `User` table would be dropped and recreated. This will lead to data loss if there is data in the column.
  - A unique constraint covering the columns `[friend1Id,friend2Id]` on the table `Friendship` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `friend1Id` to the `Friendship` table without a default value. This is not possible if the table is not empty.
  - Added the required column `friend2Id` to the `Friendship` table without a default value. This is not possible if the table is not empty.
  - Added the required column `expiresAt` to the `RefreshToken` table without a default value. This is not possible if the table is not empty.
  - Made the column `avatarUrl` on table `User` required. This step will fail if there are existing NULL values in that column.

*/
-- CreateEnum
CREATE TYPE "Status" AS ENUM ('ONLINE', 'OFFLINE');

-- CreateEnum
CREATE TYPE "Activity" AS ENUM ('AVAILABLE', 'IN_QUEUE', 'IN_GAME');

-- AlterTable
ALTER TABLE "Friendship" ADD COLUMN     "friend1Id" INTEGER NOT NULL,
ADD COLUMN     "friend2Id" INTEGER NOT NULL;

-- AlterTable
ALTER TABLE "RefreshToken" ADD COLUMN     "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "expiresAt" TIMESTAMP(3) NOT NULL;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "activity" "Activity" NOT NULL DEFAULT 'AVAILABLE',
ALTER COLUMN "avatarUrl" SET NOT NULL,
DROP COLUMN "status",
ADD COLUMN     "status" "Status" NOT NULL DEFAULT 'OFFLINE';

-- CreateIndex
CREATE UNIQUE INDEX "Friendship_friend1Id_friend2Id_key" ON "Friendship"("friend1Id", "friend2Id");

-- CreateIndex
CREATE INDEX "RefreshToken_userId_idx" ON "RefreshToken"("userId");

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_friend1Id_fkey" FOREIGN KEY ("friend1Id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Friendship" ADD CONSTRAINT "Friendship_friend2Id_fkey" FOREIGN KEY ("friend2Id") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
