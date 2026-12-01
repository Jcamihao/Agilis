-- CreateTable
CREATE TABLE "project_metrics" (
    "projectId" TEXT NOT NULL,
    "companyId" TEXT NOT NULL,
    "metrics" JSONB NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "project_metrics_pkey" PRIMARY KEY ("projectId")
);

-- CreateIndex
CREATE INDEX "project_metrics_companyId_idx" ON "project_metrics"("companyId");

-- AddForeignKey
ALTER TABLE "project_metrics" ADD CONSTRAINT "project_metrics_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "companies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

