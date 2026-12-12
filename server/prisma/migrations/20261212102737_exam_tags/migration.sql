-- AlterTable
ALTER TABLE "Question" ADD COLUMN     "exams" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- AlterTable
ALTER TABLE "Topic" ADD COLUMN     "exams" TEXT[] DEFAULT ARRAY[]::TEXT[];

-- CreateIndex
CREATE INDEX "Question_exams_idx" ON "Question" USING GIN ("exams");
