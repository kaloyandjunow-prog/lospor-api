-- Who is editing what (10.15.0): off unless Status switches it on.
CREATE TABLE "CaseActivityPolicy" (
    "id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CaseActivityPolicy_pkey" PRIMARY KEY ("id")
);

-- Where in the case a screen is: "preop:airway", "intraop:drugs".
ALTER TABLE "CasePresence" ADD COLUMN "section" TEXT;
ALTER TABLE "CasePresence" ADD CONSTRAINT "CasePresence_section_check"
    CHECK ("section" IS NULL OR "section" ~ '^(preop|postop|intraop)(:[A-Za-z]{1,32})?$');
