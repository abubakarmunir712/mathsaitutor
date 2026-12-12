-- AlterTable
ALTER TABLE "AttemptAnswer" ADD COLUMN     "mockExamId" UUID;

-- CreateTable
CREATE TABLE "MockExam" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "exam" TEXT NOT NULL,
    "status" "AttemptStatus" NOT NULL DEFAULT 'in_progress',
    "questionIds" TEXT[],
    "draft" JSONB NOT NULL DEFAULT '{}',
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "endsAt" TIMESTAMP(3) NOT NULL,
    "submittedAt" TIMESTAMP(3),
    "correct" INTEGER,
    "results" JSONB,

    CONSTRAINT "MockExam_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MockExam_userId_exam_status_idx" ON "MockExam"("userId", "exam", "status");

-- CreateIndex
CREATE UNIQUE INDEX "AttemptAnswer_mockExamId_questionId_key" ON "AttemptAnswer"("mockExamId", "questionId");

-- AddForeignKey
ALTER TABLE "AttemptAnswer" ADD CONSTRAINT "AttemptAnswer_mockExamId_fkey" FOREIGN KEY ("mockExamId") REFERENCES "MockExam"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MockExam" ADD CONSTRAINT "MockExam_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

