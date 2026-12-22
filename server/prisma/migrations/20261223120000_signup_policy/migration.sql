CREATE TABLE "SignupPolicy" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "mode" TEXT NOT NULL DEFAULT 'all',
    "allowed" TEXT[],
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "SignupPolicy_pkey" PRIMARY KEY ("id")
);
