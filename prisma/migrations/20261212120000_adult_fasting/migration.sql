-- Nil by mouth for adults and emergencies (10.14.0).
ALTER TABLE "PreoperativeAssessment" ADD COLUMN "adultFasting" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "PreoperativeAssessment" ADD COLUMN "fastingIntake" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "PreoperativeAssessment" ADD COLUMN "fastingIntakeUnknown" BOOLEAN;
ALTER TABLE "PreoperativeAssessment" ADD COLUMN "aspirationRiskFactors" JSONB NOT NULL DEFAULT '[]';

-- A hospital's own minimum fasting hours, on rows FASTING_HOURS_<intake>.
ALTER TABLE "PreopProfileSection" ADD COLUMN "hours" DOUBLE PRECISION;
