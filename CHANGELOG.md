# Changelog - LOSPOR API

## [Unreleased]

## [10.23.0] - 2026-12-31

Released with Web 10.23.0 and PWA 10.23.0. Core stays 10.22.0. No migration.

### Changed

- **Photos of lab reports and monitors are read with Ministral 14B by default**, in place of Mistral Large 3. On made-up lab reports it
  was as accurate as Mistral Large 4 and steadier in time. Large 3 and the new Large 4 stay as choices; `MISTRAL_VISION_MODEL` in the
  server's environment still decides when it is set.
- **Reading a photo may take 60 seconds.** A long report ran out of time before and was lost.

## [10.22.0] - 2026-12-30

Released with Core 10.22.0, Web 10.22.0 and PWA 10.22.0. No migration.

### Fixed

- **An allergy to a food, pollen or stings is no longer exported as an allergy to a drug.** It is an Allergic disposition with the
  substance as its answer, under `LOSPOR:ALLERGY`. Data dictionary 4.17.0.

### Added

- **Adult rule set v6** (`lospor-adults-v6`), installed beside the others and selected at the update, as every newest set. An
  institution's own set may start the new warning above the usual volume lower, not higher.
- **Every common allergen and drug group has an OMOP concept**, the same in Bulgarian and English, and its own code beside the name in
  the database. Cases saved earlier are exported with the codes too. LOSPOR concept 2000000107 for neuromuscular blocking agents.

## [10.21.1] - 2026-12-29

Released with Core 10.21.1, Web 10.21.1 and PWA 10.21.1. No migration and no change to the interface.

### Changed

- Core 10.21.1.

## [10.21.0] - 2026-12-29

Released with Core 10.21.0, Web 10.21.0 and PWA 10.21.0. No migration and no change to the interface.

### Changed

- Core 10.21.0.

## [10.20.0] - 2026-12-28

Released with Core 10.20.0, Web 10.20.0 and PWA 10.20.0. No migration.

### Changed

- **Every update switches to the newest guidance set of each age group**, also where a person had gone back to an earlier one or
  chosen a set of the hospital's own. Going back holds until the next update.

## [10.19.2] - 2026-12-28

Released with Core 10.19.2, Web 10.19.2 and PWA 10.19.2.

### Changed

- **A new guidance set is switched on when it is installed**, also where a person had chosen the one before. An
  administrator can go back; that choice is kept until a newer set comes.

### Fixed

- **Vital signs filled in automatically no longer replace measured ones** when the automatic entry arrives after them.
- A value filled in automatically after a measured one was entered elsewhere is left out quietly; "Not saved" stood in red
  over a row that was saved.
- Ending a case that is already ended answers with a code the apps understand (`CASE_ALREADY_FINALISED`).

## [10.19.1] - 2026-12-28

Released with Core 10.19.1, Web 10.19.1 and PWA 10.19.1. No migration.

### Changed

- **Insulin given or ordered as a premedication reaches the OMOP export with its code**: the entry is now "Regular insulin /
  Actrapid" (A10AB01). One saved as "Insulin" stays uncoded, as it does not say which insulin.

## [10.19.0] - 2026-12-28

Released with Core 10.19.0, Web 10.19.0 and PWA 10.19.0. No migration.

### Added

- **Fluid boluses and totals entered by hand are accepted, kept and exported.** In OMOP a bolus ends where it starts; one
  out of a running bag adds no row of its own.
- The case list carries the operation groups and diagnosis codes a case is searched by, and the indicators carry the
  operations' Bulgarian names.

### Fixed

- **Five blood tests reach the OMOP export with their code**: absolute neutrophils, lymphocytes, monocytes and eosinophils, and
  prothrombin activity (Quick). So do protamine and urapidil.
- **What still left the export without a code has one**: hypertonic saline 3% and sodium citrate, a stylet, a surgical airway
  tube, awake and retrograde intubation and intubation through a supraglottic device, a stay in recovery, and every
  preoperative question (13 more with a standard concept, the rest with LOSPOR's own). Insulin as a premedication stays
  uncoded, as the entry does not say which insulin.
- **Each change of an infusion's or a fluid's rate is exported**, at its time. Only the starting rate was. Data dictionary 4.16.0.

### Changed

- **"Today" counts a case on the day anaesthesia started**, and until it starts, on the day it was opened.

## [10.18.1] - 2026-12-26

Released with Core 10.18.1, Web 10.18.1 and PWA 10.18.1. No migration.

### Fixed

- **A vital-signs edit changes only the values it names.** An edit from an app that does not name them yet works as
  before.
- **A new rule set is installed also when a person chose the set in use.** Until now such a server never received it, so
  the paediatric rules, edition 6, could not be picked. The person's choice stays selected.
- A quick second correction by the same person reaches the other screens.

## [10.18.0] - 2026-12-26

Released with Core 10.18.0, Web 10.18.0 and PWA 10.18.0. No migration.

### Added

- **Paediatric rules, edition 6, become the default by themselves**, after an update and on a new installation. A rule
  set that a person or an institution chose is left as it is.
- **Bulgarian names for the ICD-10 rows the NHIS list does not have**, and search that tries the Bulgarian names first.

### Changed

- **A personal or institution rule may lower a maximum per kilogram, not raise or remove it.**

### Fixed

- **A database outage no longer signs people out.** When the database could not be read, the session check answered as if
  there were no session, and the apps went back to the login screen, even in the middle of a case. The read is now tried
  once more and then answered as temporarily unavailable (503), which the apps retry. Nothing is let in meanwhile, and a
  revoked, expired or suspended session is refused as before.
- **Going on to the chart no longer wipes the planned operation.**
- **Resume puts a reviewed case back in theatre** and clears its review.
- **Several cases created at the same moment no longer block one another.**
- **Cases that no longer exist leave the vital-sign statistics and their case count.**
- The stored ASA suggestion counts severe operative diagnoses, as the screens do.
- Case activity tells when the case ended or was resumed.
- A surgery not marked as high risk is said to be "not marked", no longer "low risk".
- Saved cases show their operation in Bulgarian again.

## [10.17.2] - 2026-12-24

Released with Core 10.17.2, Web 10.17.2 and PWA 10.17.2. No migration.

### Fixed

- **Switching quick login off ends only the sessions opened with a PIN.** It also ended password sessions on the same
  registered tablet. Each quick login's audit row now names the session it opened, and that is what is ended.
- **The OMOP export of fasting follows the urgency**, as the screens do: an emergency exports the last intakes, any other
  case the assignment, never both.

### Dependencies

- mysql2 3.27.0 (GHSA-f763-mv98-7rv9 / CVE-2026-139877, high). It comes with the Prisma command line; LOSPOR uses
  PostgreSQL and never opens a MySQL connection.
- Next.js 16.5.3, AWS SDK 3.1197, read-excel-file 9.3.32.

## [10.17.0] - 2026-12-17

Released with Core 10.17.0, Web 10.17.0 and PWA 10.17.0. No migration.

### Added

- **The patient questionnaire switch** per population, stored beside the typing switches in the profile row
  `PATIENT_QUESTIONNAIRE`; off unless an operator turns it on. Left out of an update it stays as it is; a value that is
  not true or false is refused with `INVALID_PATIENT_QUESTIONNAIRE`.

### Changed

- **Tobacco, alcohol and substances are not asked of a child under 12.** Smoking and substance abuse were asked at every
  age; alcohol was asked from 14. The rule is read from the catalogue: no migration and no client change.

### Dependencies

- AWS SDK 3.1192; Vite 8.4.4 in the test tools (GHSA-p4f5-76q4-ffq7, development only).

## [10.16.0] - 2026-12-16

Released with Core 10.16.0, Web 10.16.0 and PWA 10.16.0. No migration; the LabLoinc seed adds five rows.

### Added

- LOINC export codes for the absolute differential counts (751-8, 731-0, 742-7, 711-2) and Quick % (5894-1), and the four
  NHIS CL024 count keys (01-000-15, -14, -10, -13) in the concept-map seed.
- Lab photo scan: the prompt files a differential printed as a count under the absolute test and as % under the plain
  one, and a prothrombin printed as % under Quick, in seconds under PT.

### Dependencies

- Next 16.5.2, read-excel-file 9.3.29, AWS SDK 3.1191.
- semver held at 6.3.2 and 7.8.6 everywhere it is pulled in (GHSA-rfgr-cjwv-66j6, a slow pattern in range parsing; build
  tools only).

## [10.15.2] - 2026-12-13

Released with Web 10.15.2 and Mobile 10.15.2; Core stays at 10.15.0. No migration.

### Added

- **A head of department or an administrator can take a case over themselves.** They could already assign a case to a colleague
  at once, but not to themselves. The case must be in their own hospital, open, and not already theirs. The take-over is in the
  audit log and the handover history like any other. A case's capabilities say whether the reader may (`canTakeOver`).

## [10.15.1] - 2026-12-13

A patch of the API only. Core stays at 10.15.0.

### Fixed

- **A hospital appliance could not change or reset the password of someone who has a quick-login PIN.** The note written
  when the PIN goes with the old password used a key the hospital's audit refuses, and a refused audit row stops the
  password change. The key is renamed; the cloud was not affected.

## [10.15.0] - 2026-12-12

Released with Core 10.15.0, Web 10.15.0 and PWA 10.15.0. **Two migrations**, additive only
(`20261213120000_quick_login`, `20261214120000_case_activity`).

### Added

- **Quick login on registered tablets.** A hospital switches it on (it is off, and absent in the cloud). A tablet is
  registered with a one-time code (30 minutes), keeps a secret only it holds, and people who signed in there with their
  password sign in again with name and PIN. Wrong PINs lock the PIN until the full password; the PIN expires with the
  password (30 days by default); removing a tablet or switching the feature off signs everyone out of it. New routes
  `/v1/auth/quick-login` (names and sign-in), `/v1/auth/quick-login/pair` and `/v1/user/quick-login-pin`, all audited.
- **A PIN can be chosen with the new password** on the set-password page (`pin` on password-reset confirm); a refused PIN
  leaves the link unspent.
- **Editing cues.** The presence and activity routes tell a screen who is in the case, where, and who entered or changed
  what and when, only while the hospital has the cues on.

### Changed

- **Changing the PIN length removes everyone's PIN** (a PIN is stored only as a hash, so one made under another length could
  never match). People choose a new one in Settings after their next password sign-in; the audit row says how many went.
- Quick-login tries are counted before they can succeed, so a burst of guesses cannot get past the limit or a lock.
  A tablet's pairing has a wider limit per address (30 per 15 minutes) and a cap for the whole hospital (120), because
  traffic through the tunnel shares one address.
- The activity answer is read in the database instead of in memory, and carries a `revision`. Clients send it back as
  `?rev=`, so a change that only became visible late is not missed; older clients keep using `?since=`.
- Changing the editing-cues policy is filed under Security in the audit log.
- A password change or reset removes the PIN that went with the old password.
- Presence ends at once when a screen is hidden or put to sleep, instead of after its heartbeat lapses.

## [10.14.0] - 2026-12-11

Released with Core 10.14.0, Web 10.14.0 and PWA 10.14.0. **One migration**, additive only
(`20261212120000_adult_fasting`).

### Added

- **Nil by mouth for adults and emergencies.** `PreoperativeAssessment` gains `adultFasting` (an adult's fasting order),
  `fastingIntake` (an emergency's last intakes) and `fastingIntakeUnknown`. The case API reads and writes them, and only
  the population's own order is kept. Aspiration risk is not stored: the apps read it from the record.
- **The hospital's own fasting hours.** `PreopProfileSection` gains `hours`, validated and served in the section config.
  The print data carries the minimums for the case's population (`fastingMinimumHours`).
- **OMOP export.** An adult's fasting hours (`LOSPOR:ADULT_NPO_HOURS`, concept 2000000078) and the last oral intake (LOINC
  67517-3, with the Unknown answer LA4489-6). Data dictionary 4.15.0. Central needs the 2000000078 row in its LOSPOR vocabulary
  before a hospital exports it.

## [10.13.0] - 2026-12-10

Released with Core 10.13.0, Web 10.13.0 and PWA 10.13.0. No migration.

### Added

- **Settings follow the account.** `PATCH /v1/user` accepts five more preference fields, kept in the account's preferences: `theme`
  (`dark` | `light`), `uiScale` (80–150), `intraopLayout` (`classic` | `calm`), `caseReminders` (true/false) and
  `vitalsReminderMinutes` (3, 5, 10 or 15). Any other value is refused with 400. Web and PWA save them there, so a clinician's setup
  shows on every device they sign in on.

### Changed

- Dependencies: Next 16.5.1, jose 6.3.1, AWS SDK 3.1189, read-excel-file 9.3.25.

## [10.12.3] - 2026-12-08

Released with Core 10.12.2, Web 10.12.3 and PWA 10.12.3. No migration and no change to the request and response contract.

### Fixed

- **A benchmark naming only institutions you may not see no longer answers for a wider group.** It returns an empty result.
- **A research read that would pull a huge number of cases into memory is stopped.** Summaries stop at 250,000 cases and distributions at 1,000,000 rows; the
  request answers 413 `RESEARCH_QUERY_TOO_LARGE` instead of exhausting the server. Narrow the period or the institutions.

## [10.12.2] - 2026-12-07

Released with Core 10.12.2, Web 10.12.2 and PWA 10.12.2. No migration and no change to the request and response contract; the version moves so the release gate and
the appliance name one set of versions (Core 10.12.2 counts the card answers of an implied arrest in the suggestion statistics).

## [10.12.0] - 2026-12-06

Released with Core 10.12.0, Web 10.12.1 and PWA 10.12.0. No migration and no change to the request and response contract; the version moves so the
release gate and the appliance name one set of versions.

## [10.11.1] - 2026-12-06

Released with Hospital 1.17.0. Core stays 10.11.0, Web 10.11.0 and PWA 10.11.1. No migration and no change to the request and response contract.

### Changed

- **Queries inside a transaction run one at a time.** The bundled-baseline provisioners (v1, v3, v4, v5), the theatre-change message and the
  pediatric drug rule replacement sent several queries at once on the transaction's single connection, which `pg` 8 reports as deprecated
  ("Calling client.query() when the client is already executing a query") and `pg` 9 removes. The results are the same.
- **The indicator sweep logs a fixed code only.** `INDICATOR_SWEEP_FAILED` no longer carries the error object, which can hold case data; the Hospital
  runtime log allows nothing else.

## [10.11.0] - 2026-12-06

Released with Core 10.11.0, Web 10.11.0 and PWA 10.11.0. **Web and API ship together**: the demo case endpoint is gone, and the
indicators have a new period. No migration.

### Added

- **Indicators for all time**, `GET /v1/indicators?period=all`, with the monthly and yearly trends.
- **An intraosseous line is exported as one OMOP row.** The line (concept 4257889, the insertion of a needle for intraosseous infusion)
  carries its place, side and needle in the source value, `VASCULAR_ACCESS:Venous › Intraosseous › Proximal tibia › Left 25mm`, and the
  time of the line, or of the `IO access` marker when the line has none. The bare event row stays only for a case that has no line. No new
  concept and no new column.

### Changed

- **The figures behind the indicators are worked out in the background.** Each case's summary is kept (version 4: it now carries the
  local day) and rebuilt by the five-minute sweep of `/v1/internal/close-expired-cases`, within a budget of twenty seconds and two thousand
  cases a round; a request reads one query of what changed instead of every case.
- `minimatch` is pinned to 11.0.10 (advisories GHSA-cf2h-pxjq-68xw, GHSA-c859-jr93-m5j4, GHSA-hqmv-qgp3-jx75, GHSA-3924-r96c-gp9w). Next 16.5.0 and the minor
  updates of the AWS SDK, jose and read-excel-file.

### Removed

- **`GET /v1/cases/demo`**, the example case of the guided tour, which the Web no longer has.

## [10.10.0] - 2026-12-01

Released with Core 10.10.0, Web 10.10.0 and PWA 10.10.0. No migration.

### Security

- **`cross-spawn` 7.0.6 to 7.1.2** (a transitive dependency; advisory GHSA-ghv9-86vm-4v8m, CVE-2026-137199, published 2026-12-01). On Windows it could
  be made to run commands through a batch file's arguments. It is not reachable on the Linux appliance; the dependency audit of the Hospital
  appliance refuses a critical advisory all the same, so it is fixed here. The lock file changes in that one entry only.


### Added

- **The planned anaesthesia reaches the OMOP export.** The technique, airway devices and instruments, vascular lines and ventilation
  planned after the operation, recorded at the preop visit in both apps, were stored but never exported. Each planned item is now one
  `observation` row of "Planned procedure" (4226140), with the same concept as its performed counterpart, so a researcher can set
  planned against performed. Free text never leaves: a hospital's own option exports as the bare code `OTHER`, and a line's size, depth
  and typed label are left out. A cancelled case's plan is exported too.
- **A guard against silent gaps.** A test now compares the database schema with the data dictionary: every stored clinical column must
  have a dictionary entry, or be listed in `data-dictionary-register.ts` as described by an existing entry or as not exported, with the
  reason. The columns the export deliberately leaves out are listed there with the reason (the software's ASA suggestion, the equipment checklist and how a coded row was recorded were decided on 2026-12-01: not exported).

### Changed

- **Data dictionary 4.14.0.** New entries for what the export already carried but the dictionary never mentioned: the research
  identifier (`person_source_value`), a cancelled case and its coded reason, and the performed procedure; plus the planned anaesthesia.

## [10.9.1] - 2026-11-30

Released with Core 10.9.1. No migration: the new setting is one more row of the existing preop profile table. Core and the PWA were
published as 10.9.0; the API and the web app ship the 10.9.0 work for the first time here, with 10.9.1 (the three must be one version).

### Added

- **Diagnoses and comorbidities typed as written** where the hospital allows it (`diagnosesFreeText`, stored as the profile row
  `DIAGNOSES_FREE_TEXT`; off unless turned on, and a non-boolean answer is refused with `INVALID_DIAGNOSES_FREE_TEXT`). A typed
  diagnosis carries no code, so in the OMOP export it is concept 0 with its text.
- **Finalisation names the blocker** "something was still running at the end of the case; stop it, or mark it as continuing after the
  case" (`running_at_case_end`), instead of the generic refusal.

- **The deployment's clinical time zone** (`LOSPOR_CLOCK_TIMEZONE`): declared to the clients as `clock.zone` in
  `/v1/capabilities`, so every new case starts in it; the dashboard's day and month and the indicator periods are read in it.
  Unset (serverless), `clock.zone` is null and the calendar days stay in Europe/Sofia, as before.

- **An entry before the case start is refused** (`timeline_rule`, code `BEFORE_CASE_START`), when it is more than one chart
  column (five minutes) before the start: the chart begins at the start rounded down to five minutes, so the first column is
  never refused for it. The full instant is compared, date included (00:10 in a case started at 20:00 is the next day). Only
  the entry being written counts: what was already charted is not refused when the start is moved later.

- **An arrest dose with a reconstructed time** (tapped on the arrest card) is exported over the arrest it was given in: its
  `drug_exposure_start_datetime` is the start of the arrest (the Cardiac arrest or CPR started), its end the ROSC or Death that
  ended it -- given at some moment in that window. Without a known arrest it stays its day alone, as before.

- **`LOSPOR:DRUG_TIME_APPROXIMATE`** (concept 2000000077, in `data/omop/LOSPOR_CONCEPT.csv`): an observation beside each arrest dose
  exported over its arrest, so the window is not read as an infusion. The data dictionary says so.

### Fixed

- **A diagnosis or comorbidity typed as written is cleaned before it leaves in the OMOP export** (an ЕГН, long numbers, dates,
  e-mail and names), as a typed medication is; a coded one passes through.
- **The arrest window of an approximate dose** follows Core's reading: each Cardiac arrest is its own episode, a CPR with no arrest
  open is one too, and an arrest logged after such a CPR is the same; the window starts at the latest such start before the dose.
- **The indicators' default period and the nurse shift days** are read in the deployment's zone, as the dashboard is.
- A `LOSPOR_CLOCK_TIMEZONE` that is not a valid zone is said once in the log instead of being ignored silently.

### Changed

- **The history of difficult venous access** is asked in the anamnesis, not the physical examination, in every profile.

### Tests

- The finalise route refuses a running infusion at the case end, in words; the sections settings (read, write, invalid); the
  anamnesis catalogue; the typed diagnosis in the OMOP export; `/v1/capabilities` declares the clock zone, set and unset; the nurse's shift day is the hospital's calendar day, not UTC's (`nurse-scope.test.ts`).

## [10.8.0] - 2026-11-23

Released with Core 10.8.0. New tables and values, no change to a clinical column; run `prisma migrate deploy` (migrations `20261123120000_senior_nurse` and `20261124100000_case_staff_log` are the newest).

### Added

- **A senior nurse** (migration `20261123120000_senior_nurse`). Nurses see every case of their hospital and change only the ones
  they are on (put on by hand, through their theatre, or by themselves) -- a senior nurse changes every case of her hospital and
  puts nurses on cases. The administrator and the head of department put nurses on any case, a doctor on her own. A nurse may put
  herself on a case that has no nurse (`{ take: true }`) and hands her own place to another nurse. A nurse account is never made a
  doctor, and a doctor with open cases is not made a nurse. A nurse's personal export holds only her own cases.
- **The nurses of a theatre are put on its cases**: when a nurse is put on a theatre for a day, when a case is put in a theatre
  and when a case's planned date changes. A place stays until the case is finalised.
- **Who was on a case, and when** (migration `20261124100000_case_staff_log`): every joining and leaving of a doctor or a nurse is
  recorded and kept for good -- the database refuses to change or remove a row, and only a deleted case takes its rows with it.
  Filled in for existing cases. `GET /v1/cases/{id}/staff`.
- Refusals say why: the authority route returns a readable message with its code, in Bulgarian too.

### Fixed

- A refused save (409) no longer leaves the planned date changed and logged; a nurse's edit no longer drops the doctor's allergy
  acknowledgement; a recipient of a case is never a nurse.

- **Anaesthesia nurses** (migration `20261122100000_anaesthesia_nurses`). A nurse role; the nurses of a case (assigned,
  by theatre, handed over to another nurse); nurses on a theatre for a day; an optional planned operation date. A nurse
  reaches only her own and her theatre's cases and writes only intraop and postop. She is refused finalising, deleting,
  unfinalising, cancelling, handing over to a doctor, preoperative edits, a new case and giving a drug despite an
  allergy warning. Capabilities say whether the reader is a nurse; Bulgarian messages for the nurse routes.
- **Who has a case open** (migration `20261122110000_case_presence`): `POST` and `DELETE /v1/cases/{id}/presence` keep
  one row per person and device for a minute and answer who else is in the case. A notice only.
- **Prompt answers** may name a section change and a kept vitals event.

### Changed

- **Several people can work in one case.** The case lock no longer refuses a second editor: the last edit wins, and a
  stale write is still told apart by its made-at header (an event made before a later one is refused as superseded).
- **An airway or vascular event deleted from the chart takes its device or line off the section.**
- **OMOP:** an infusion, fluid or agent that went on after the case is exported with `LOSPOR:CONTINUES_AFTER_CASE`
  beside its row. `continuesAfterEnd` is accepted on stops.
- Dependencies: `jose`, `read-excel-file`, the AWS SDK clients and `puppeteer-core` to their latest minor; `effect` is
  held at 3.22.5 or later (the Prisma CLI's configuration loader pulled in 3.20, which has a published ReDoS advisory).

## [10.7.0] - 2026-11-19

Released with Core 10.7.0. No column changes.

### Added

- **Clinical baseline v5.** The three inhaled agents become clinical rules, so an agent's range, step and quick
  buttons are versioned and editable like any dose: `ADULT_AGENT_PROFILE` (adults, 271 rules) and
  `PEDIATRIC_AGENT_PROFILE` (children, 369 rules). v5 is v4 plus those six rules; nothing is changed or removed, and
  the values are those in use before (sevoflurane 0-8, desflurane 0-18, isoflurane 0-5, step 0.1).
- **v5 becomes the platform's rules by itself after an update**, but only where the 10.2.0 release made the
  selection (v4). A selection a person made is never overwritten. It installs beside v2, v3 and v4, which stay
  exactly as installed, under its own release principal `lospor-release:10.7.0`; its publication evidence is the
  exact difference from v4. Fingerprints are pinned, so a later change to the rules must be a new baseline.

## [10.6.0] - 2026-11-16

Data dictionary 4.13.0; no column changes. Released with Core 10.6.0.

### Added

- **Preoperative vitals can be made optional, per population.** Four switches -- the vitals section required, and
  blood pressure, heart rate and respiratory rate each -- are stored beside the preop section switches (no
  migration; no row means required, so nothing changes until an operator chooses) and returned in the section
  config. `updatePreopSectionConfig` takes them as `vitals` and refuses an unknown key.
  - Finalization, submit-for-review and the direct-create promotion read the population's rule from the published
    profile, so a case the form lets through without vitals can also be closed, and one a site still requires them
    for cannot. A paediatric case falls back to the adult profile, as the case read does.
- **A current medication typed as written**, behind a per-population switch (`medicationsFreeText`, off by
  default). With it off the server still accepts an uncoded medication: older cases, EHR imports and queued
  offline saves can hold one.

### Changed

- **Export of a typed medication.** Its name (no ATC code, no INN) is cleaned of ЕГН, long numbers, dates and
  email, as a note is. The two-capitalised-words name guess stands down only when the text starts with a product
  or INN from the drug list, so "Prestarium Neo 5 mg" keeps its name and "Ivan Petrov" does not.

### Fixed

- **A medication list with one typed entry was refused at save where identifying text is screened.** The name
  guess switched on for the whole list, list drugs included. It now stands down when every entry is from the list
  or starts with a known medicine.

## [10.5.0] - 2026-11-16

### Changed — OMOP export (exchange contract 2.9.0, data dictionary 4.12.0)

Found by a 200-case end-to-end export through a Hospital appliance and Central on 2026-11-15.

- **Times.** `observation_datetime`, `device_exposure_start_datetime`/`_end_datetime` and
  `procedure_end_date`/`_end_datetime` are exported.
  - Gas settings, pump rates, TCI targets, drug concentrations, a failed line and resuscitation events keep
    their moment.
  - An airway device and a blood unit keep their time in and out.
  - Monitoring runs from the anaesthesia start to its end.
  - General anaesthesia is timed at the Induction marker, else at the anaesthesia start.
  - Positions charted on the timeline leave at the moment each began, instead of as an untimed list.
- **One row per fact.** The technique, airway device, airway tool and ventilation mode used to leave a second,
  concept-0 observation beside the procedure, device or measurement that already carried them. Those
  observations are gone.
- **Standard concepts that were not used.**
  - Blood loss is 4254486 Estimated blood loss, in mL.
  - A drug allergy is 439224 Allergy to drug, with the drug as its value.
  - The charted age is 3022304 Age, in its own unit and in days.
- **LOSPOR's own vocabulary.** What the OHDSI vocabularies cannot name now carries a LOSPOR concept at or above
  2,000,000,000 instead of 0: Aldrete items, Apfel, POVOC, COLDS, Steward, PAED, NIPS items, TCI settings, fluid
  totals, line details and others.
  - The vocabulary ships as `data/omop/LOSPOR_CONCEPT.csv` (Athena CONCEPT format), generated from
    `src/lib/omop-mapper/lospor-vocabulary.ts`.
  - Ids are permanent.
- **Provenance leaves the patient rows.** Rule, preset and dose-calculation provenance and the clinical rules
  version stay in LOSPOR's audit and are no longer OMOP observations.

### Changed — ICD-10 mapping

- **A code WHO retired** (K35.0, Q35.2, I84 and 61 others) maps through its retired ICD10 concept when it has no active
  one; the seed no longer filters sources on `invalidReason`.
- **A code OMOP does not hold maps through its nearest parent.** NHIS uses WHO's optional subdivisions (an external
  cause's place and activity, a musculoskeletal site), one level below OMOP's ICD10, so 23,373 codes left as concept 0.
  They now take the concept of the nearest parent the vocabulary holds (W37.48 → W37, M15.81 → M15.8), method
  `*-parent-maps-to`, confidence 0.8, with a note naming the parent; the full code stays in the source value. The
  2026-09-14 decision to leave them at 0 is replaced. `icd10-omop.json`: 39,211 of 39,613 codes map (was 15,838).

### Fixed — security

- **OMOP export** redacts the typed answer to a preoperative question (`assessmentAnswers.valueText`); it left as the
  observation value uncleaned.
- **A head of department was refused lab and monitor scans** on every case of the department not assigned to them:
  both routes selected the owner's institution, not the case's. `CaseAccessRecord.institutionId` is now required,
  so a select that leaves it out does not compile.
- **Monitor scan** no longer logs the AI provider's error body.
- **Transactional email** no longer logs the recipient, and a Brevo failure keeps only its status and error code.

### Changed

- Core 10.5.0.

### Dependencies

- No minor or patch updates since 10.4.2. `npm audit --omit=dev`: 0.

## [10.4.2] - 2026-11-15

### Fixed

- **Unit indicators counted the first hours of a day on the day before.** The period is read as Europe/Sofia
  calendar days (`src/lib/indicators-period.ts`), so a case started between midnight and 02:00/03:00 is today's.
- **Lab scan.** The provider's response body was read outside the timeout and the error handling: a non-JSON 200
  became a 500, and a body that stalled never timed out. Both are now handled.

### Changed

- Core 10.4.2.

### Dependencies

- No minor or patch updates since 10.4.1. `npm audit --omit=dev`: 0.

## [10.4.1] - 2026-11-14

### Fixed

- **Lab report scans put values on the wrong rows.** A phone stores a portrait photo with its pixels sideways and an
  EXIF tag saying how to turn it; the AI provider ignores the tag, so the model read the table at 90 degrees. On a
  blood gas plus blood count photo the count came back shifted by a row or two (WBC 19 for 34.57, MCV 74 for 89).
  Tested against Mistral with that photo, three runs each: as the phone stores it 31 right / 15 wrong; upright
  51 / 0. The clients now send upright pixels (Web and Mobile 10.4.1); for an image that still arrives turned, the
  server reads the EXIF orientation (`src/lib/jpeg-orientation.ts`, no image library) and tells the model how to
  turn it.
- **A saturation was filed as a partial pressure.** The old prompt could store sO2 68.8 % as PaO2 68.8 mmHg and a
  total CO2 as PaCO2. The prompt now says what sO2 and tCO2 are not, and leaves tCO2 out.

### Changed

- **The lab-scan prompt asks for each row whole before naming it**: printed name, value, unit and section, then the
  library entry by the row's own name. Answers come in JSON mode (`{ "results": [...] }`); the earlier bare array is
  still read. A test printed twice on one report (haemoglobin in the blood gas and in the blood count) is returned
  twice.
- The scan itself is one function, `scanLabImage()` in `src/lib/lab-scan.ts` (prompt, provider call, conversion from
  the printed unit), so the appliance's Status test scan shows exactly what a clinician gets.

### Added

- `LabScanLocal` in `src/lib/lab-scan-prompt.ts`, for a hospital's own lab-scan settings (Hospital 1.9.1, Status):
  the names its laboratory prints, each tied to a library entry, and a short note. Both are added after the
  released rules and never replace them; a printed name in the table goes to its entry in code, whatever the model
  chose. `labScanLocalProblems()` refuses a target outside the library, a repeated name and over-long settings.

### Dependencies

- No minor or patch updates since 10.4.0. `npm audit --omit=dev`: 0.

## [10.4.0] - 2026-11-14

### Added

- **Procedure names in Bulgarian.** `GET /v1/search/procedures` returns each group's and section's Bulgarian name
  (`groupBg`, `domainBg`) and `GET /v1/search/procedures/codes` each operation's (`descriptionBg`, `domainBg`,
  and `groupBg` for the list). The English fields are unchanged. The names are the hisbg-nomenclatures translation of
  all 82,121 ICD-10-PCS codes, reviewed row by row, with the 330 procedure groups and 32 sections
  (`src/data/procedure-labels-bg.json`, 18 MB, generated by `export-procedure-labels-bg.cjs`).
- **Search in Bulgarian and by clinical words**: a query matches the operations' Bulgarian names and synonyms, and
  curated clinical words per group in both languages ("гастрошизис", "Hirschsprung", "VP shunt"). The match words
  are not sent to the client.

### Changed

- Procedure search uses Core 10.4.0's word-by-word matching and ranking (see Core's changelog). A search takes about
  0.1 s on the full table.
- The offline vocabulary generator writes the Bulgarian names and clinical words into Core's bundled copy.

### Dependencies

- AWS S3 clients 3.1169, read-excel-file 9.3.17, eslint 10.15 (minor and patch only). `npm audit --omit=dev`: 0.


## [10.3.2] - 2026-11-12

### Fixed

- **The case list pages in a fixed order.** Cases created in the same instant (a bulk import) had no fixed order, so
  a page boundary between them could repeat one case and lose another; the list now orders by creation time, then
  id.
- **Lost audit entries and a failed auto-end say what they lost.** The log line names the audit action and entity,
  and the auto-end failure names the case and the error.

### Dependencies

- Next 16.4.6, jose 6.2.17, read-excel-file 9.3.15, puppeteer-core 25.17, the AWS S3 clients 3.1167. `npm audit
  --omit=dev`: 0. The version also moves with the web and phone apps, which carry this release's other changes.


## [10.3.1] - 2026-11-09

### Changed

- **Version only.** The API moves to 10.3.1 so that the web app, the phone app and the API stay one version, as the
  cross-repo gate and the hospital appliance require. This release's changes are in the phone app (the Jet button in
  the timetable, the Equipment airway shortcut, calmer overflow cues, the preop header) and the web end-to-end test.

## [10.3.0] - 2026-11-09

### Changed

- Released with Core 10.3.0 and the web and phone apps: the planned procedure on the postoperative record became a
  Status switch in the SPS Reminders group. The API needed no new field or route for it; the switch travels in the
  SPS settings the clients already read.

### Dependencies

- `minimatch` is overridden to the patched 11.0.5 (GHSA-g3hv-75wg-m249, reached through `archiver`'s `readdir-glob`
  and the lint tool chain), and `jose` takes its patch update. `npm audit --omit=dev --audit-level=high` finds nothing.

## [10.2.0] - 2026-11-02

### Added

- **`clinical-rules:install-v4`:** installs the v4 baselines on a deployment whose
  earlier baselines were arranged by hand (the public cloud), as `install-v3`
  did for v3. A dry run unless `--apply`; `--select` points the platform at v4
  with an audited `CLINICAL_RULESET_SELECT` row.
- **Account-wide interface preferences:** the existing `User.preferences` JSON
  contract now stores case layout, timetable layout, and vitals-chart expansion;
  legacy browser/device keys are imported without replacing sibling settings.

- **Intraoperative contract:** invasive-pressure vitals, technique sides,
  unilateral spinal, urinary-catheter records, airway-device entries, and the
  expanded event and suggestion data are persisted and exported.
- **Equipment preparation state:** the intraoperative contract stores optional
  Smart Equipment preparation markers separately from the clinical record.
- **Automation service:** the API serves reminders, learned event succession,
  per-clinician screen preferences, and per-automation settings.
- **Context-link persistence:** account-wide per-suggestion switches,
  case-scoped definitive dismissals, exact technique/side answers, and
  structured airway/technique patches now use the canonical event contract.
- **Vital-question settings:** the existing account preference contract now
  carries independent vital-question line switches, and Core provenance for
  accepted/dismissed vital questions is available to the automation statistics
  path.
- **Sedation OMOP timing:** a `Sedation started` event can provide the clinical
  timestamp for the selected sedation technique without creating a duplicate
  procedure row.
- **Fluid status preference:** the user preference contract now accepts the
  Smart Hybrid or Legacy Fluid status presentation.
- **Event log preference:** the user preference contract now accepts the Smart
  Timeline stream or Legacy event-log presentation.
- **Clinical baselines:** the release includes the new fingerprinted rule
  baselines and the updated data dictionary.

- **Case reads for the anaesthesia record:** `GET /v1/cases/{id}?deleted=1` adds
  `deletedEvents` (the entries deleted from the case, each with the minute it
  was deleted); `GET /v1/cases/{id}?view=timetable` is a narrow read of the
  chart, start, zone and procedure name (13 KB against 148 KB for a long demo
  case); `print-data` always carries `deletedEvents`; the PDF route renders
  the record as portrait pages with one landscape timetable page.
- **Timed complications, shocks and end corrections (from the 10.1.0 work):**
  `IntraopAutomationPolicy` and `GET /v1/intraop/automation` (the settings, and
  per-band reading counts for the vitals questions); `complication`,
  `defibrillation` and `prompt_answer` events validated at the boundary;
  `CaseComplication.endTimestamp`; open vitals episodes close at the case end;
  and changing the end of an ended case needs a coded reason and is audited
  (`CASE_INTRAOP_END_CORRECTED`).
- **Atomic intraoperative patches:** airway and vascular patches travel with
  their event; events can be marked `timeApproximate`; suggestion acceptance per
  automation and a succession overview are served for Status.
- **Export:** complication start and end times in `CONDITION_OCCURRENCE`, the
  drug moment and the standard route on drug exposures, a flag on a gas change
  made from a treatment card, and the research export writes every table the
  mapper emits. Data dictionary 4.11.0.

### Changed

- **Core comes from its tag:** `@lospor/core` is pinned to `github:…/lospor-core#v10.2.0`
  again; the 10.2 work had swapped it for `file:../lospor-core`, which a clean checkout
  cannot resolve.
- **Vital-sign statistics:** the hospital's reading distribution behind the
  vitals questions now counts finalised cases only, and reads invasive and
  cuff pressures alike. A case in progress no longer feeds the limits it is
  being measured against.
- **Running tally for the vitals questions:** the distribution is kept as a
  small running tally (`VitalStatTally`, migration
  `20261107100000_vital_stat_tally`). Finalising a case adds its readings and
  undoing finalisation takes them back, so opening an intraoperative screen
  costs the same whatever the size of the database. Existing finalised cases
  are counted once, the first time the statistics are read after the update.
- **Research export:** invasive blood-pressure concepts, technique-side
  modifiers, catheter concepts, and complication start/end times are mapped to
  the release contract.

- **Faster reads:** the deleted-entries query reads the deleted rows first and
  only the version numbers of the active rows that share their ids, instead of
  every event's JSON.
- **Dependencies:** Next 16.4.5, Prisma 7.10.1, zod, puppeteer; `fast-uri` 3.1.9
  (four moderate advisories).
- **Scripts** no longer carry a hard-coded password or LAN addresses.

### Fixed

- **A stale PostgreSQL test:** the intraoperative automation test assumed the vitals
  questions are off by default; they have been on since the suggestion defaults changed,
  so its "off" case now says so. Found by the first PostgreSQL run on a fresh database.
- **A 5 s test limit:** the 300-case event schema test takes about 5 s on a busy machine
  and now has a 30 s limit.
- **Airway list clearing:** an explicit empty Smart airway list now clears the
  legacy airway-device and size fields as part of the same partial save, so a
  removed device is not reconstructed on the next load.

- **Automation write races:** linked context events are coalesced under the
  case lock, contradictory inferred techniques or block sides return a typed
  conflict, and stale additive airway/vascular patches are rebased safely.

- **Replay-safe batches:** an identical automation batch retry is a no-op and
  does not consume another intraoperative revision; automation statistics read
  from a repeatable-read snapshot when supported by PostgreSQL.

## [10.0.2] - 2026-10-29

### Changed

- **Release-train follow-up:** version synchronized with the web score-race
  hardening release; API contracts are unchanged.
- **Postoperative partial saves:** derived Aldrete, Steward, FLACC, NIPS and
  PAED totals now recompute from the complete persisted section and preserve
  an incomplete score when a client sends explicit `null` values.

## [10.0.1] - 2026-10-29

### Changed

- **Maintenance release:** the API development lint toolchain now uses ESLint
  10.13.0; runtime and clinical contracts are unchanged.

## [10.0.0] - 2026-10-28

### Added

- **Preoperative sections and orders:** persisted section configuration,
  ward orders, medication instructions and consultation specialties, with
  append-only case copies and audit-safe cancellation.
- **Postoperative and unit workflow:** pain items, paediatric Steward data,
  drug colours, operating theatres and ward indicator policies/summaries.
- **Case lifecycle:** cancellation routes and immutable cancellation data,
  preoperative suggestions, review/lock/transfer actions, consent printing
  and the corresponding generated OpenAPI contracts.

### Changed

- Research and OMOP mappings now carry the new preoperative, postoperative,
  cancellation, theatre and indicator data without treating presentation-only
  colours as clinical record data; the data dictionary and quality warnings
  were updated with the same contract.

## [9.15.1] - 2026-10-20

On Core 9.15.0. Released with web, phone and docs 9.15.1; the phone's Start at
sheet gained the start date.

### Added

- **`clinical-rules:install-v3`**: installs the 9.15.0 (v3) clinical baselines
  on a deployment whose v2 was arranged by hand, by running only the v3 step
  of the bundled provisioner, so the rows are the release's exactly; v2 is
  untouched. `--select` points the platform selections at v3 under a named
  administrator. A dry run, rolled back, unless `--apply`. Used on the public
  deployment on 2026-10-19.

## [9.15.0] - 2026-10-19

Data dictionary 4.5.0 → 4.8.0. Nothing has been exported for research yet,
so no dataset needs migrating.

### Added

- **Target-controlled infusions.**
  - **Accepted events:** the event schema accepts the model and site on a
    start only, a target in the model's unit and range, and a pump total only
    on a stop, with its unit.
  - **Totals:** fluid totals use the model with the preop patient.
  - **Research export:** the dose is the model's amount, or the pump's own
    total when entered. Observations record the model, site, opioid switch,
    every target, and both the calculated and the pump total. A pump total in
    mL that cannot become an amount (no syringe strength) is kept as
    `LOSPOR:TCI_TOTAL_PUMP_ML`.
- **Both infusion rates.**
  - **Events:** `volumeRateMlPerHour` is validated on events.
  - **Fluid balance:** `IntraoperativeRecord.infusionsMl` (migration
    `20261018120000`) is derived from the pump rates and counted in the
    fluid balance.
  - **Export:** `LOSPOR:DRUG_INFUSIONS_ML`, with each start's pump rate and
    strength.
- **Preop summary and written consent** (migration
  `20261016120000_preop_documents`).
  - **Settings:** `PreopDocumentPolicy` holds the two switches (both off) and
    the print layout, A to E, B by default.
  - **Consent texts:** `ConsentTemplateVersion` is append-only, enforced by a
    trigger.
  - **Print records:** `CaseConsentPrint` records the version, fingerprint,
    layout and techniques of every printed consent, and refuses a print onto
    a finalised case.
  - **Routes:** `GET /v1/preop/documents`, `POST /v1/cases/:id/consent-prints`,
    and `?doc=preop-summary` on the PDF route.
  - **What Status saves:** the policy, consent versions and history, each
    audited.
  - **Print data:** carries the whole questionnaire and the planned
    anaesthesia.
  - **Blank pages:** a PDF whose page never signals ready falls back to the
    live page instead of printing blank.
- **Planned anaesthesia**: `PreoperativeAssessment.plannedAnaesthesia`
  (JSONB object, migration `20261017120000`).
- **ASA suggestion stored beside the class chosen** (migration
  `20261015120000_asa_suggestion`). Each preop save stores the class, the
  deciding rules and the rule version. The research query reports agreement
  for each rule, with small groups hidden.
- **Preop catalogue: 82 questions** (30 baseline, 52 additions). New ones:
  - Gupta's functional status and procedure type, adult choice questions
    whose risk is derived on export (`LOSPOR:GUPTA_MICA_RISK_PERCENT`);
  - previous ICU admission;
  - alcohol use from 14, with heavy drinking and withdrawal follow-ups;
  - children's vaccination in the last 2 weeks;
  - bleeding and transfusion asked of children too.

  All are off by default. A choice answer exports concept 0 with its option
  key.
- **Paediatric fasting as nil-by-mouth assignments**, one export row per
  intake (`LOSPOR:PEDIATRIC_NPO_<CATEGORY>_HOURS`).
- **Clinical rule baselines v3** (release 9.15.0), installed beside v2 in the
  same transaction; the platform selection moves from v2 to v3 only where the
  1.2.0 release made it. Fingerprints pinned.
- **Bulgarian for every API error message**, and a test that fails when a new
  message has none. Bulgarian-name switches in the preference schema and the
  case PDF.

### Changed

- **Research dates and times are the theatre's clock.**
  - **Dates:** every `*_date` is the local date in the case's zone.
  - **Times:** every `*_datetime` is the local time with its offset
    (`2026-06-02T01:30:00+03:00`), the same moment as before.
  - **Before:** a case begun between midnight and the UTC offset was dated the
    day before.
  - **No zone:** a case with no recorded zone keeps UTC.
- **Research record**: POVOC, POVOC risk and COLDS are recorded once per case;
  they were copied onto every diagnosis row. The five Aldrete subscores are
  included. Smoking, difficult-airway history and PONV stay unknown when
  unanswered, instead of being read as No.
- **POVOC risk and Gupta are derived, not stored.** New saves leave the POVOC
  risk column empty, and the export derives it from the count. `gutaScore` is
  no longer written or exported.
- **Apfel history question** asks "PONV or motion sickness", as the form
  always did, and exports concept 0 (a combined question).

### Fixed

- **A flaky database test.** The preop profile and preop answers PostgreSQL
  tests failed about one run in three when run in parallel. They now take
  turns.

## [9.14.5] - 2026-10-11

## [9.14.5] - 2026-10-11

### Added

- **One preoperative profile for adults and one for children** (migration
  `20261010120000_preop_profile_per_population`). A case's answers, its
  required-question check and its suggestions follow the profile of its mode,
  and each answer row records the profile it was given under. The existing
  profile becomes the adult one; on the first use after the upgrade the
  paediatric profile is created as a copy of it, so nothing an operator chose
  changes. A profile change names its population and lists exactly the
  questions that population is asked; a question it is never asked is refused
  (`PREOP_QUESTION_OTHER_POPULATION`). The case read and `GET
  /v1/preop/profile` send both profiles in one shape (`byMode` per
  question), keeping the adult settings at the top level for older clients.

## [9.14.4] - 2026-10-10

### Security

- **Dependencies patched**: Next.js resolved to 16.3.8 (six high advisories),
  sharp 0.35.5 (GHSA-wq5f-xc86-pv6w), source-map-js 1.2.2
  (GHSA-68fv-2mgg-jv7q) and js-yaml 4.3.2. No behaviour change.

## [9.14.3] - 2026-10-07

### Fixed

- **The save-time identifying-text tests pin the cloud mode.** They inherited
  the deployment mode from the environment, so the hospital, which runs them
  in hospital mode, saw them fail. Tests only; no behaviour change.

## [9.14.2] - 2026-10-06

### Changed

- **Identifying text is no longer refused at save on a hospital appliance.**
  Clinical phrases read as names or dates ("Ритмична Сърдечна дейност", "ЕКГ от
  12.10.2026", "Paracetamol Sopharma") and the save was refused. On a hospital
  appliance free text is now stored as typed, inside the hospital, and cleaned
  whenever it leaves. The cloud service, and any deployment that does not say it
  is a hospital, still refuses it at save.
- **Exports clean free text only.** Diagnoses, procedures, drug and allergy
  lists, medication names and event labels leave as they are; free text keeps
  every rule (name, date, ЕГН, long number, email). The intraop event log is
  cleaned only in its typed parts, no longer in drug names and units.

## [9.14.1] - 2026-10-06

No API changes. Released with Web and PWA 9.14.1 so the three ship as one set;
Core stays 9.14.0.

## [9.14.0] - 2026-10-04

### Added

- **Finalization warns about an unacknowledged allergy clash** (Core 9.14.0).
  A dose on the chart that matches a recorded allergy and carries no
  acknowledgement is reported as the warning
  `unacknowledged_allergy_conflict` at `intraop.medications`. It never blocks.
- Drug and infusion events may carry `allergyAck` (`{ allergy, level }[]`),
  the clinician's acknowledgement of a matching allergy. It is stored with the
  event and kept through reprojection; it is not part of the research export.

### Changed

- **The EHR import review offers an age whatever the case's mode** (Core 9.13.9).
  The plan this server builds no longer holds a paediatric age back from an
  adult case; the client switches the mode when the age is added.
- Core dependency moved to 9.14.0.
- Release manifest names 9.14.0.

## [9.13.8] - 2026-10-03

### Fixed

- **Dashboard "today" and "this month" are counted by the database.** They
  loaded every accessible case and filtered in JavaScript. They are now UTC
  ranges for the Europe/Sofia calendar day and month, counted in PostgreSQL
  (moved from Hospital 1.4.21, which had changed only its own copy). A case
  whose intraoperative month label is empty is counted by its creation date,
  as before. Covered by a PostgreSQL test across the Sofia day boundary.
- The release manifest names 9.13.8 for Core, API, web, mobile and docs; it
  had not been updated since 9.13.3.

### Changed

- Core dependency moved to 9.13.8.

## [9.13.7] - 2026-10-01

### Security

- **Updated Next.js to 16.3.8** in the API runtime and lint toolchain. This
  clears the critical `GHSA-vcvr-r3jv-pc5j` remote-code-execution advisory in
  `next/og` without an audit exception.

## [9.13.6] - 2026-10-01

### Fixed

- **Required and recommended pre-op questions remain independently
  configurable.** Required questions continue to gate only the transition to
  intra-op; recommended questions remain non-blocking, and the API keeps the
  exact per-question profile settings.
- A case patched with the accepted ISO `startedAt` intraoperative time now
  enters `IN_PROGRESS` just like one patched with the wall-clock `startTime`.
  This keeps submit-for-review available to imports and older clients that use
  the instant form.
- The API pins Core 9.13.6 for the coordinated 9.13.6 application release.

## [9.13.5] - 2026-09-30

### Security

- **Refreshed the shared Core dependency** to 9.13.5, which carries the
  patched high-severity transitive dependency set. API behavior is unchanged.

## [9.13.4] - 2026-09-30

### Fixed

- **Finalization honors the Case clinical mode.** Submit-for-review, manual
  finalization, automatic close, and direct-create readiness now pass the
  authoritative Case mode to Core, so imported pediatric pre-op rows without a
  repeated mode are evaluated with pediatric age rules.

## [9.13.3] - 2026-09-28

### Changed

- **Home medications and allergies come from Core's medication list** (NHIS
  CL009 plus the BDA products it lacks): the drug search, the Drug table seed,
  the concept-map seed and the bundled OMOP numbers all read it. The search no
  longer reads the Drug table first and a separate file second, two lists that
  could answer the same query differently. It also finds by ATC code, and each
  result carries its list id and national code.
- **Bundled OMOP numbers regenerated** (Athena, RxNorm 2026-06-01) for every
  ATC code in the new list: 1,414 codes, up from 1,036; no existing mapping
  changed.
- The old list moved to data/bda/drugs.json, as a source for the generator
  only; the national register snapshot is data/nhis/CL009.json.

### Fixed

- **A combination home medication exports as the combination** (OMOP's
  convention). It was mapped through its ATC code alone, whose Athena "Maps
  to" names one ingredient of some combinations: Co-Diovan (valsartan with
  hydrochlorothiazide, C09DA03) exported as valsartan, and a code naming
  several ingredients exported concept 0. A combination now takes its own
  RxNorm Clinical Drug Form where one matches every product of those
  ingredients in the list (161 ingredient sets); otherwise it is one
  drug_exposure row per ingredient, each naming the product and carrying no
  dose (110); and concept 0 where RxNorm names only some of its ingredients
  (23). New column Medication.standardConceptIds (migration
  20260928120000_medication_concept_ids); rows saved before keep what they
  had. Single-substance products are unchanged.
- The personal-data export test builds a whole ZIP and overran the default
  timeout under a full parallel run; it has 20 seconds.

## [9.13.2] - 2026-09-28

### Changed

- Release manifest names web, mobile and docs 9.13.2. No API change.

## [9.13.1] - 2026-09-28

### Fixed

- The 9.13.0 PostgreSQL route suites create their users with a username, which
  the hospital database requires.
- The release manifest named docs v9.12.1; it names the released docs.
- **A delete that changes nothing leaves the intraop revision alone.** A
  delete made before the entry's latest edit (412 SUPERSEDED), or a repeat of
  one already done, advanced the revision anyway, and every other screen then
  met a conflict it had no reason for. Refused before anything moves, as the
  add and edit routes already were.

## [9.13.0] - 2026-09-28

### Added

- Responses carry `X-LOSPOR-Server-Time` (epoch milliseconds) so the apps
  can correct "now".
- The event schema validates `recordedAt` and `stopConfirmed`; finalising
  refuses unconfirmed stops.
- **The last change made wins across devices,** not the last to arrive.
  Each event change records when it was made (`X-Lospor-Made-At`, capped at
  two minutes past now); an older edit or deletion arriving late is refused
  with 412 `SUPERSEDED`, and an edit made before a deletion cannot bring the
  entry back. Migration `20260927120000_case_event_made_at`.

### Tests (test coverage review)

- The edit and delete event routes on PostgreSQL: timeline rules on an edit,
  a late older edit or deletion refused, a finalised case refused.
- Moving a case's end earlier or start later past charted entries.
- The preop suggestion routes: a case sees only its own suggestions,
  reviews only through its own case, acceptance never overrides the
  clinician's answer.

### Fixed (release sweep)

- An add sent again because its first reply was lost could re-create an
  entry deleted since on another screen, or overwrite a later edit with the
  older version. The add route now applies the same last-change-made rule and
  answers 412 `SUPERSEDED`; a genuine retry of the same add is unaffected.

### Included from 9.12.3 (never released on its own)

#### Changed

- **Core 9.12.3.** Stored charts now carry each infusion's real instants and
  recorded weight basis. Version aligned with Web and Mobile 9.12.3, which the
  appliance ships as one set.

## [9.12.2] - 2026-09-26

### Fixed

- **The automatic end records the end time and the duration.** It wrote the
  end instant alone, so an automatically ended case had no end time or
  anaesthesia duration in the case list, the research copy or the OMOP export.
  It now sets both as a saved end does.

## [9.12.1] - 2026-09-26

### Changed

- **Released with Web and Mobile 9.12.1** (repeated saves from the web chart,
  Resume after reopening an ended case, sign-in flash). Core stays 9.12.1.
- The automatic end logs a fixed code only when a case cannot be ended,
  without the case id or the error.

## [9.12.0] - 2026-09-26

### Changed

- **Timeline writes follow the shared rules.** An event that would put a stop
  before its start, change or stop something not running, stop before a later
  change, or record a vital in the future is refused (400 `timeline_rule`).
  Deleting a start deletes its changes and its stop.
- **The whole-chart write paths are retired.** `PUT /cases/:id/events` answers
  410 and a case PATCH carrying `timetableData` or `keyEvents` answers 400;
  the chart is only ever rebuilt from single events. Legacy snapshots are no
  longer turned back into events.
- **The stored chart matches the apps**: read at the case end once ended, with
  column 0 on the five-minute row of the start.
- Moving an existing end earlier or start later is refused while entries would
  fall outside; finalisation refuses entries left after the end.

### Added

- **48-hour automatic end.** A started case not ended 48 hours later, with
  nothing saved to it for 48 hours and no screen open on it (so a case charted
  retrospectively is never taken), ends at its last recorded entry, marked `autoEndedAt`
  (cleared on Resume) and audited as the system. It runs in the appliance's
  five-minute sweep, a daily cron (`/internal/auto-end-cases`) and when the
  case is opened. Migration `20260926120000_intraop_auto_ended`.

### Removed

- Ranitidine, from the drug list and its source data.

## [9.11.5] - 2026-09-25

### Fixed

- **An accepted suggestion keeps its provenance.** It was stored with no
  option while the forms hold the same answer as `optionKey: "YES"`, so the
  next autosave saw a new answer and rewrote it as the clinician's, dropping
  the suggestion (for unintentional weight loss, the link to the diagnosis
  that stops OMOP exporting the condition twice). Accepting now stores the
  forms' option code, and a plain yes/no is compared with or without it, which
  also protects rows accepted before this release.

### Changed

- **submit-for-review 409s carry a code:** `CASE_ALREADY_FINALISED` and
  `CASE_NOT_IN_PROGRESS`, so the clients can say "already finalised" instead
  of "unreachable". Released with Web and Mobile 9.11.5; Core stays 9.11.4.

## [9.11.4] - 2026-09-25

### Changed

- **Released with Core, Web and Mobile 9.11.4.** No API behaviour change. The
  autosave fix (a queued save sent twice could overwrite a newer edit) is in
  Core; the clients stop re-sending unchanged intraoperative sections.

### Tests

- **The preoperative query-count test no longer breaks other suites.** It
  emptied the preop catalogue and profile for real while the other PostgreSQL
  suites ran against the same database, wiping their data mid-run. It now
  measures inside a transaction that is always rolled back.

## [9.11.3] - 2026-09-25

### Changed

- **Version alignment only, no behaviour change.** Released with Mobile
  9.11.3, which stops a reopened case from autosaving blank preop values
  before the case has loaded.

## [9.11.2] - 2026-09-25

### Fixed

- **Preoperative saves still failed with a 500 on the hosted demo after
  9.11.1.** Its database had never been given a catalogue or a profile, so
  the first save had to create both. Creating the profile with a nested
  write resolved each of the 75 questions with its own queries, 172 in all;
  with the API about 90 ms from its database that took 16 seconds and ran
  out the save's 5-second transaction, every time. The profile is now
  created with flat writes (23 queries in all from an empty database).
- **The one-off setup no longer runs inside a clinician's save.** Case
  create and update, the profile read and suggestion generation first put
  the catalogue and profile in place in a transaction of their own (up to
  30 seconds); the save itself then finds the profile in five queries.

### Added

- A PostgreSQL regression test counts the queries of setting up an empty
  database (at most 30) and of an already-set-up one (at most 6).

## [9.11.1] - 2026-09-25

### Fixed

- **Preoperative saves failed with a 500 after upgrading a database that ran
  9.10.7.** The first save on the new release brings the stored question
  catalogue up to the bundled one, inside the save's own transaction. It
  wrote the 75 questions and their options one row at a time, about 300
  round trips; on a hosted database that outlived the 5-second transaction,
  everything rolled back, and the next save tried again, so every preop save
  and the profile read failed. The catalogue is now compared in one read and,
  only if it differs, written in two statements; questions a release adds
  are added to the profile in one insert.
- **A case's first preoperative save** creates its answer rows in one
  statement instead of one per question, and resets to "not asked" in one
  statement, for the same reason.

### Changed

- Web, Mobile and API are released together at 9.11.1; Core stays 9.11.0.

## [9.11.0] - 2026-09-24

### Changed

- **One bundled catalogue and one in-place preoperative profile.** The
  catalogue follows the release (1.4.8) and provisioning mirrors it into the
  database by upsert. Operators reorder, switch on or off and mark questions
  required, every change audited. Baseline questions start on, additions off,
  none required. Profile versions, case pinning and the adoption route are
  removed (migration `20260924120000_preop_single_profile_answers`).
- **The answer rows are the research record for every question.** A question
  that is on has one row per case (the answer, or NOT_ASKED); a question that
  is off has none. Follow-ups exist only while their parent is Yes; a late
  answer to a switched-off question is kept and marked; an unchanged answer is
  never rewritten. Partial autosaves keep stored answers.
- **OMOP exports every catalogue question from the answer rows only**, with
  the concept recorded in the catalogue (verified against Athena 2026-09-13,
  0 where no standard concept says what the question says). This ends the
  double export of baseline answers. `value_as_string` is now YES/NO.
- **Required questions are checked at continue-to-intraop, not on draft
  save.** The case read reports `preopRequiredMissing`.

### Added

- **Finalization lock on answers and suggestions.** Answer and suggestion
  rows of a finalized case are refused by the database, and every write bumps
  the case revision. Suggestion routes take the case lock.
- **Research filters** for preop answers, intraoperative drugs (ATC prefix)
  and data accepted from the hospital system.

### Fixed

- **Preop autosave stuck on "saved locally".** An unanswered toggle is no
  longer refused as NOT_ASKED, a refused answer returns
  `PREOP_ANSWER_REFUSED` with the blocked fields, and server faults return
  500 instead of 400.
- **A case created with preop already filled in now writes its answer rows**
  in the same transaction as the case.
- **Listing suggestions for a case without a preop** no longer returns other
  cases' suggestions.

## [9.10.7] - 2026-09-23

### Added

- **Definition-driven preoperative assessment.** The API now persists the
  appliance-wide catalog, immutable versioned profiles, case profile pins,
  relational answers, deterministic suggestions, audit events, and the
  approved preoperative OMOP/research export behavior for Hospital 1.4.7.

### Changed

- **Core 9.10.4 is the shared contract baseline.** The API release manifest
  pins the exact Core, Web, Mobile/PWA, Browser, and Docs refs used by the
  cross-repository release gate.

## [9.10.6] - 2026-09-23

### Changed

- **Shared EHR import contract aligned with Core 9.10.3.** The API release
  carries the vital-sign and medication mapping fields used by Hospital 1.4.6
  while preserving source codes and clinician review semantics.

## [9.10.3] - 2026-09-20

### Changed

- **Version alignment only, no behaviour change.** The API, Web and Mobile clients are released as one set and share request contracts, and LOSPOR Hospital verifies that the three vendored versions match. Web moved to 9.10.3 for the refreshed PeriOp Laboratories mark, so API and Mobile move with it.

## [9.10.2] - 2026-09-16

### Fixed

- **Intraoperative vital writes now enforce the same safety contract everywhere.** Field-level event validation issues are returned from individual event endpoints and full-log reconciliation alike, applying core's hard device-scale checks (BIS, TOF ratio, SpO2) consistently rather than only on the path that happened to check them.

## [9.10.1] - 2026-09-15

### Fixed

- **The E2E admin test account had no case-inspection or export access.** `scripts/seed-e2e-user.ts` gave it aggregate query only, the same as any ADMIN gets implicitly; inspection, export and OMOP export still come only from an explicit `ResearchAccessGrant`, same as everyone else, and this account never received one. Test-tooling only — no production behavior changes.

## [9.10.0] - 2026-09-15

### Added

- **IV fluids and blood products export coded.** `fluid_start` events are stamped at save from core's hand-checked fluid table (`MANUALLY_CURATED`), so saline, Hartmann's, Plasma-Lyte, Ringer's acetate, the dextrose mixes and lipid emulsion stop exporting concept 0, and each strength of saline, HES and mannitol has its own clinical drug. Each blood unit now exports as a `device_exposure` product row and a `procedure_occurrence` transfusion row (`INTRAOP_BLOOD:`), with its volume as the device row's `quantity` in mL (`unit_concept_id` 8587; new `device_exposure` columns `quantity`, `unit_concept_id`, `unit_source_value`, matching exchange contract 2.5.0), instead of a drug row; packed red cells previously exported B05AX01's concept, a technetium tracer. Cell salvage exports as the autotransfusion procedure, its volume in observation `LOSPOR:BLOOD_PRODUCT_UNIT_ML`. The case-total transfusion row is written only when no units were charted.
- **Premedication exports as coded drugs.** Each premedication entry is mirrored as its catalogue drug with WHO ATC code, dose, unit and route instead of one uncodable line of text, so it maps through ATC to its RxNorm concept (added to `lab-drug-omop.json`: 224 of 231 catalogue ATC codes). Phases are DAY_BEFORE, dated D-1, and MORNING, dated D; records saved with "evening" read as DAY_BEFORE.
- **Research numbers for labs and drugs without a terminology import.** `src/data/lab-drug-omop.json` (Athena LOINC 2.82, ATC 2026-02-01, RxNorm 20260601; `scripts/generate-lab-drug-omop.mts` rebuilds it) gives all 92 LOINC codes LOSPOR records their concept and 198 of 205 catalogue ATC codes their standard RxNorm targets. `seed-concept-maps` falls back to it for lab, NHIS CL024 and catalogue drug rows, so labs and catalogue drugs export a standard concept on every site; Athena, when imported, still wins.
- **One condition row per concept.** An ICD-10 code OMOP decomposes into several standard concepts (E11.2: type 2 diabetes, and a kidney disorder due to it) used to export `condition_concept_id` 0. `ConceptMap`, `PreopDiagnosis` and `Comorbidity` gain `standardConceptIds` (migration `20260914130000_condition_concept_ids`), the concept map seed fills it from Athena or the bundled numbers, and the OMOP export writes one condition row per concept with the same source value.
- **Imported procedures in the research copy and the operation list.** A procedure imported with a declared `sourceVocabulary` (КСМП) is mirrored under that vocabulary with its crosswalked group, instead of `LOSPOR_PROCEDURE` with no group. `/v1/search/procedures/codes` takes `suggested=` and lists those operations first, marked.
- **Research numbers for diagnoses without a terminology import.** `src/data/icd10-omop.json` (from Athena ICD10 2021 Release; `scripts/generate-icd10-omop.mts` rebuilds it) holds, for 15,774 of LOSPOR's ICD-10 codes, the OMOP concept ids they map to, and nothing else: no SNOMED CT codes or descriptions. `seed-concept-maps` uses it where no Athena is imported, so 13,204 codes export `condition_concept_id` on every site. Codes mapping to several concepts (2,570) map to all of them, and the NHIS national extensions (23,438) stay source-only rather than borrowing their parent's concept.
- **Exact planned operations.** `GET /v1/search/procedures/codes?group=&q=` lists the ICD-10-PCS operations inside a procedure group (up to 200, with the total), narrowed by the clinician's words; "laparoscopic" reads as ICD-10-PCS's "percutaneous endoscopic". An operation chosen there is mirrored under `ICD10PCS` with its standard OMOP concept, a group chosen alone under `LOSPOR_PROCEDURE_GROUP` with none. The concept ids ship in `src/data/icd10pcs-omop.json` (81,902 standard and 195 RxNorm, from Athena ICD10PCS 2027; `scripts/generate-icd10pcs-omop.mts` rebuilds it), so `seed-concept-maps` gives every site research codes for exact operations without a terminology import.
- **`NOTICE.md`** names the owners of the reference data in this repository, including the LOINC copyright notice its licence requires, and states that OMOP vocabularies are imported by each site from Athena.
- **Procedure search in Bulgarian.** Each procedure group carries the words of the Bulgarian procedure names (КСМП 2020, NCPHA) that crosswalk to it, so "холецистектомия" finds Cholecystectomy online and in the offline copy. `generate-vocabulary.mts --procedures-only` rebuilds the offline procedures without a database.
- Added a reviewable NHIS CL011 merge utility that updates the shared Core ICD-10 bundle from a normalized official snapshot without committing the source workbook.

### Changed

- The ICD-10 bootstrap seed now synchronizes the complete shared Core bundle into the API database, keeping server search and offline clients on the same codes and authoritative labels.

### Fixed

- **Home medications and allergies picked from the drug list had no usable ATC code.** `src/data/drugs.json`, scraped from the BDA register, stored every substance code as the register prints it ("L01BC 2", not L01BC02), so no concept map row could ever match and each one exported concept 0, with or without a terminology import. The list is repaired (3,431 codes), `normalizeAtcCode` (`src/lib/atc.ts`) repairs the spelling wherever a code arrives (drug search, the preop medication mirror, the Drug seed, the scraper), and `lab-drug-omop.json` now also carries the drug list's codes: 961 of its 1,107 codes resolve in Athena, 883 to a single RxNorm ingredient. `seed-concept-maps` seeds those codes, so 2,938 of 3,525 coded drug-list entries export a standard concept on every site. Combination codes with several ingredients stay source-only, as before. Already saved cases keep what they stored.
- **Drug search without a Drug table returned no ATC code to the web form.** The drugs.json fallback returned `atc` only, while the web and mobile forms read `atcCode`; both are now returned.
- **Diagnosis search matched English synonyms only after a terminology import.** `src/data/icd10-synonyms.json` (142,221 ICD-10-CM descriptions for 9,667 ICD-10 codes, Athena ICD10CM FY2027; `scripts/generate-icd10-synonyms.mts` rebuilds it) is loaded by `seed-icd10-from-bundle.ts` into `Icd10Synonym` under `bundle-` ids. Once a terminology import has written its own synonyms, the bundled rows are removed and the imported ones left untouched.
- **The laboratory seed now treats Anti-Xa as explicitly uncoded.** It seeds 65 coded tests, reports one intentional exception, and lets Anti-Xa export as `LAB:Anti-Xa` with no fabricated LOINC or OMOP concept.
- **Every AI feature failed as soon as a Mistral key was configured.** The advisor, lab-photo reading and vitals-scan reading defaulted to `open-mistral-7b` and `pixtral-12b-2409`, both retired by Mistral (30 March 2025, 31 December 2025) before this repository ever shipped a key. `src/lib/mistral-models.ts` gives the four routes dated, current defaults, matching the values the Hospital appliance already carries in its own `external-ai-models.ts`.

- **ICD-10 concept seeding no longer chooses an arbitrary first OMOP target.**
  Exact active Athena source codes map only when they resolve to one distinct
  active standard concept. Intentional one-to-many `Maps to` decompositions,
  source concepts without a target, and NHIS extensions absent from Athena stay
  explicit `SOURCE_ONLY` rows with the Athena version and reason recorded.
  Reseeding clears stale automatic mappings while preserving `MANUALLY_CURATED`
  and `REJECTED` review decisions.

## [9.9.5] - 2026-09-07

### Fixed

- **The hosted API had not been published since 9.8.0.** 9.9.0 added a cron
  running the case-closure sweep every fifteen minutes. Vercel charges for
  sub-daily cron schedules and this deployment is on a plan without them, so
  the entry did not make the sweep run slowly — it made every deployment be
  *rejected*. 9.9.0, 9.9.1, 9.9.2 and 9.9.4 all merged and tagged with every
  required check green while the live API stayed at 9.8.0, because the Vercel
  check is not a required one.

  The cron is removed. `vercel-crons.test.ts` now pins the rule — nothing
  sub-daily, and this route specifically excluded — so re-adding it fails a
  test that explains why instead of silently freezing publication again.

### Changed

- **Automatic case closure is an appliance feature.** The appliance schedules
  this route every five minutes from the delivery worker, which is where the
  thirty-minute review window can actually be honoured, and a new
  `delivery.case-close-sweep-scheduled` overlay rule there stops a vendor pass
  from dropping it. On the hosted deployment nothing schedules it: a case
  closes if a clinician still has it open when the countdown expires, and
  otherwise stays in `AWAITING_REVIEW` until someone acts on it. That is stated
  in the route's own comment rather than left to be discovered.

## [9.9.4] - 2026-09-07

### Fixed

- **The review countdown could start on a case that could never be closed.**
  `POST /v1/cases/:id/submit-for-review` and case creation both gated on
  `evaluatePostopReadiness`, which asks only for a complete Aldrete score and a
  disposition, while finalization asks for the five preoperative sections, an
  intraoperative record with both times and a technique, and the postop. So a
  case with a four-field preop and no intraoperative record at all could enter
  `AWAITING_REVIEW` and promise a closure that could not happen. The comment on
  the route claimed the two checks were the same; they were not, and the only
  way to keep that claim honest is for there to be one. Both entry points now
  call `evaluateCaseReadiness`, the same evaluation finalization performs, and a
  refusal returns 422 with the blocking issues named.

- **Cases that could not be closed wedged automatic closure for everyone.** The
  sweep takes the twenty-five oldest `AWAITING_REVIEW` cases, oldest first, and
  a refused case kept its `awaitingReviewAt` — so it was re-selected on every
  run for ever. Twenty-five such cases at the head of the queue meant the
  twenty-sixth was never examined: one ward's unfinished paperwork could stop
  automatic closure for the whole hospital, silently. A refusal now defers the
  case with an exponential backoff (15 minutes, doubling, capped at a day), and
  resubmitting it clears the backoff.

### Added

- `Case.closeAttemptCount` and `Case.closeNextAttemptAt`, with an index on
  `(status, awaitingReviewAt, closeNextAttemptAt)` for the sweep's query.
  Migration `20260907190000_case_close_attempt_backoff`.

## [9.9.3] - 2026-09-07

### Changed

- Version only, to keep the api/web/pwa set on one number. The PWA needed
  9.9.2 to serve correctly where it is mounted under a path prefix, and 9.9.3
  to stop the intraoperative screen redrawing itself on every autosave; the
  three are released together and share request contracts, so they move
  together. No API change.

## [9.9.1] - 2026-09-07

### Fixed

- **Depends on Core 9.9.1** (unused-import cleanup, no behavioral change).
- Removed 33 unused imports found by running `eslint --max-warnings 0` for
  the first time against this repo, almost all of them concept-table
  imports left in `omop-mapper.ts` by the 9.9.0 OMOP mapper split. No
  behavioral change.

## [9.9.0] - 2026-09-07

### Changed

- **Depends on Core 9.9.0.**

- **AWAITING_REVIEW is reached only through the clinician's own action, never
  by autosave.** `POST /v1/cases/:id/submit-for-review` is new: it runs the
  same postop-completeness check `finalize()` applies and, only if it
  passes, promotes the case and stamps `awaitingReviewAt`. It is idempotent —
  revisiting the summary does not restart the countdown. Both `POST
  /v1/cases` and `PATCH /v1/cases/:id` used to promote a case to
  AWAITING_REVIEW the moment a merged postop record happened to become
  complete — on the create path that meant a single-field postop object sent
  at creation, and on the patch path it meant whichever autosave completed
  the last Aldrete field, starting the 30-minute closure countdown before
  the clinician had said they were finished. `AWAITING_REVIEW` is also now
  rejected from the generic `PATCH` body schema, the same way `COMPLETE`
  already was, so a client cannot request the transition directly and skip
  the check.

- **An automatic closure is attributed to the system, not the assignee.**
  `finalizeCaseWithinTransaction`'s audit row and finalization snapshot now
  record `"System (automatic closure)"` as the actor when the pending-close
  sweep closes a case, with the assignee kept alongside as `assignedUserId`
  in the audit detail. Previously the assignee's own id was recorded as the
  actor, distinguished only by the audit action name — legally and
  audit-wise ambiguous, since the record read the same whether that
  clinician had pressed Finalize themselves or had gone home an hour
  earlier.

- **`/v1/cases` orders by clinical urgency, not creation date or the status
  enum's declared order.** A dashboard capped at `take` rows now sees
  AWAITING_REVIEW cases first, then IN_PROGRESS, then DRAFT, then COMPLETE
  last — computed tier-by-tier (`priority-case-list.ts`) rather than a
  single `orderBy`, since Postgres only sorts an enum column forward or
  backward by its declared ordinal and no such ordinal matches this
  priority. `skip`/`take` are honoured across the whole sequence, not reset
  per tier.

- **`/v1/cases` returns true dashboard counts (`counts`), not counts derived
  from the returned page.** `dashboardCaseCounts` computes "today", "this
  month", "active", "drafts", "awaiting postop", "complete" and "ICU" over
  the whole accessible set by querying the database directly, and
  "handovers" as pending transfers addressed to the requesting user
  specifically (matching `/v1/cases/transfers/pending`'s own default),
  independent of the case-access `where` clause. Both dashboards previously
  computed every one of these by filtering whatever page happened to be
  loaded, so a clinic with more cases than that page's `take` saw
  understated numbers, and "handovers" mixed together outgoing transfers,
  incoming ones, and — for an admin/HOD — transfers between two other people
  entirely.

- **`skip`/`take` are truncated to integers** before reaching Prisma, which
  rejects a non-integer value with a 500; a fractional query string (`"1.5"`)
  is finite and previously passed the existing range check unrounded.

### Added

- **`GET /v1/cases` selects `preop.ageValue`/`ageUnit`** alongside
  `ageYears`, and **`transfers.toUserId`** alongside `transfers.id`, so
  clients can tell a precisely-recorded infant age from an absent one, and a
  handover addressed to the current user from any other pending transfer on
  a visible case.

### Fixed

- **The EHR outbound quantity parser** (`ehr-fhir-body.ts`) now rejects a
  `valueQuantity.value` that is not purely numeric (`"70kg"`) instead of
  truncating it to a plausible-looking number, via a local copy of core's
  `strictFiniteNumber` — duplicated rather than imported because the
  appliance's vendored core tree predates this export; replace it with the
  real import at the next re-vendor.
- **The EHR control-plane network policy** now refuses a literal link-local
  or cloud-metadata address (`169.254.0.0/16`, `fe80::/10`) over HTTPS
  unconditionally, closing a gap `isPrivateHost` deliberately did not cover
  (link-local is a different, always-forbidden category from "private",
  which remains a legitimate destination).
- **Two intraop-log merge bugs**: a web clinical event could be logged twice
  under the same label at two different columns and collapse into one, and
  a grid-vitals bridge could re-log a field a vital event had already
  recorded at that column instead of merging only what was missing.
- **Conflict-detection guard 1** no longer fires when the client sent a
  usable revision instead of (or in addition to) a base timestamp, and every
  guard now reports its own real reason (`missing_conflict_timestamp` /
  `stale_revision` / `stale_timestamp`) instead of one guard's result
  silently falling back to another's label.
- **`unfinalize`** now clears `awaitingReviewAt`, so an unfinalized case does
  not carry a stale countdown into whatever happens next.
- A migration backfills `awaitingReviewAt` for any case that reached
  AWAITING_REVIEW before the column existed — otherwise the pending-close
  sweep, which requires the column to be non-null, would never have found
  it.

### Changed (OMOP export)

- **`omop-mapper.ts` split from one 3,717-line file into `src/lib/omop-mapper/`**:
  concept tables, row types, id/date helpers, quality-warning checks, and
  seven per-domain mapping functions (person/visit, preop clinical, planned
  procedure and medications, intraop, selections, complications, postop)
  threaded through a shared `CaseMapperCtx`. `mapCasesToOmop` itself is now
  521 lines of orchestration. No behavioural change — the full mapper test
  suite (228 tests) passes unchanged before and after.

## [9.8.0] - 2026-09-06

### Changed

- **Depends on Core 9.8.0**, which resolves an age from a date of birth by
  calendar arithmetic rather than by dividing days by an average year — so a
  patient is eighteen on their eighteenth birthday, which is the boundary the
  paediatric mode check sits on.

- **`@lospor/core` moved off the local `file:../lospor-core` path** and onto
  the released tag. That path had been committed rather than only present in a
  working tree, so HEAD could not be built by anyone but the machine it was
  written on.

### Fixed

- **Two dependency advisories that had fixes npm did not offer.** `fast-uri`
  and `mysql2` both had patched releases available; for mysql2 npm proposed
  downgrading Prisma three major versions instead, because `npm audit fix`
  reasons about the direct dependency rather than the transitive one. Both are
  `overrides` applied with `--package-lock-only`, with the platform-specific
  lockfile entries counted before and after and held at 95 — a regenerated
  lock on Windows strips the binaries other platforms need, and Linux CI then
  dies on bindings that are present locally.

## [9.7.2] - 2026-09-03

### Fixed

- **Every production deploy failed.** 9.7.1 added bundled-baseline provisioning
  to the production build, chained so that a baseline which could not be
  established stopped the release. It stopped every release instead, on
  `BUNDLED_BASELINE_PARTIAL_STATE`, and left `main` unable to reach production
  at all — including any fix for the condition causing it.

  The mistake was about what the provisioner is for. It installs onto a pristine
  deployment and verifies its own work by its release principal; a deployment an
  administrator configured through the application is, to it, an unfamiliar
  state it must refuse to touch. That refusal is right — it cannot tell a
  half-finished install from a deliberate choice — but it is a poor gate for a
  build, because legitimate history then blocks shipping forever.

  The public deployment is that case: both baselines are published and selected
  there, arranged by hand. Nothing was wrong with it.

### Added

- **`clinical-rules:inspect-bundled-baselines`**, which reports what a
  deployment holds — the counts the provisioner requires, the platform presets
  and selections, and the audit rows — and writes nothing. The provisioner names
  the rule that was broken but not the state that broke it, because it is inside
  a transaction it is about to abandon; this is how to look without guessing.

## [9.7.1] - 2026-09-03

### Fixed

- **The public deployment had no platform ruleset at all.** An appliance runs an
  installer that puts the bundled adult and paediatric rulesets in place and
  selects them for the whole deployment. This deployment has no installer, and
  the provisioner was reachable only from `prisma/seed.ts` and by hand — so
  `lospor-adults-v2` (251 rules) and `lospor-pediatrics-v2` (335 rules) were
  never installed and never selected, quietly, for as long as it had been
  deployed.

  A production deploy *is* this deployment's installation, so it now does what
  an installer does: `prisma migrate deploy`, then provision and select both
  baselines. Chained with `&&`, so a baseline that cannot be established stops
  the release exactly as a failed migration does — skipping quietly is precisely
  how its absence went unnoticed.

  Safe to repeat on every deploy: the provisioner reports `installed` or
  `verified` from inside one serializable transaction, and refuses a partial or
  conflicting state rather than writing over it.

## [9.7.0] - 2026-09-02

### Added

- Per-item provenance on imported clinical data, an optional blood loss field,
  and OMOP concept mappings for the airway examination.

## [9.6.0] - 2026-08-31

### Fixed

- **Lab report scanning returned 403 for every caller.** 9.5.0 added a per-case
  consent gate to `POST /v1/ai/read-labs`, requiring `aiOptIn: true` in the
  request body, and no client sent it. The web app was updated in the same
  release; the phone app was not, and its 9.5.0 contained no source change at
  all, so lab scanning was broken in production from the moment 9.5.0 shipped.

### Changed

- **Lab scanning is now case-scoped, and consent is read from the record.**
  `POST /v1/ai/read-labs` is replaced by `POST /v1/cases/{id}/ai/read-labs`,
  which loads the case, checks access, and reads `preop.aiOptIn` from the
  database — a client-supplied `aiOptIn` is ignored entirely.

  The old route took the caller's word for consent, so any authenticated caller
  could assert consent the clinical record did not contain. That matters more
  here than anywhere else in the system: this route sends a photograph of a lab
  printout, which carries the patient's name and EGN in its header, and no
  redaction is possible on an image. An attestation the server never checks is
  not a consent control. The monitor scanner has always done this correctly and
  is now the pattern both image routes follow.

  The cost is that a report cannot be scanned into a case that does not exist
  yet — the client saves first, then scans. That is the same order the monitor
  scanner already required, and the only honest one: an unsaved draft has no
  recorded consent to read. The text-only advice routes are unchanged, because
  what they send is redacted and a draft has somewhere to send it from.

## [9.5.0] - 2026-08-31

### Fixed

- **`redactText` destroyed Bulgarian and Title-Case clinical text on every path
  that leaves the system.** The "two capitalised words is probably a name"
  pattern put the whole Cyrillic block (`Ѐ-ӿ`, U+0400–U+04FF, lowercase а–я
  included) in its *uppercase-first-letter* position, so any two adjacent
  Cyrillic words matched whatever their case. Reproduced against the shipped
  regex: `остър апендицит` → `[REDACTED]`, `Захарен диабет тип 2` →
  `[REDACTED] тип 2`, `хронична обструктивна белодробна болест` →
  `[REDACTED] [REDACTED]`, while the equivalent lowercase Latin text was
  untouched — locale-asymmetric data destruction, worse in Bulgarian than in
  English. Both AI advise routes build their prompt with
  `redactText(buildPatientSummary(...))`, so in a Bulgarian hospital the model
  was asked for ASA class, airway strategy and drug cautions about a patient
  whose diagnosis, planned procedure, comorbidities and previous
  Cormack-Lehane grade had been blanked — without being told anything was
  removed, and with a prompt that tells it not to refuse. OMOP research exports
  were corrupted the same way. `\p{Lu}` already covers Cyrillic capitals; the
  explicit range was the entire defect.
- **The name heuristic no longer runs over coded clinical vocabulary.** Even
  once the range was fixed, `Acute Cholecystitis`, `Laparoscopic
  Cholecystectomy` and `Sodium Chloride` are all genuinely two capitalised
  words. `redactText` now takes `nameHeuristic: false`, which keeps every
  structural check — validated EGN, 7+ digit numbers, dates, email — and drops
  only the guess. It is passed for diagnosis, planned procedure, allergy and
  medication names, event labels, and the AI patient summary, whose fields are
  entirely an allowlist of numbers, enums, catalogue labels and literals this
  codebase writes itself. `findPII` already carried exactly this exemption via
  `skipNameCheck` for the same drug fields at data entry; the read-time path
  now agrees with it, and `omop-export-source.ts` applies to its scalar columns
  the reasoning its own comment already applied to the JSON ones.
- **Neither AI image route required consent, and neither recorded a
  successful transfer.** `/v1/ai/read-labs` and `/v1/cases/[id]/vitals-scan`
  each send a photograph — of a laboratory report, or of a monitor screen — to
  the configured provider. No text redaction is possible on an image and none
  is attempted, and a lab printout carries the patient's name and EGN in its
  header, so these are the most identifying payloads the system can transmit.
  Both were reachable with the AI opt-in unticked, while the consent text next
  to that tickbox promises that only structured clinical fields are sent.
  `vitals-scan` now reads `aiOptIn` from the database like the case advise
  route; `read-labs` is unscoped by design (it serves draft cases with no row
  yet) and now requires the client to assert consent explicitly. Both write an
  audit row on success — previously only *failures* left any trace, which is
  the inverse of the right priority.
- **A rejected AI request extended its own cooldown.** `checkBurst` recorded
  the request timestamp before comparing it, so every retry refreshed the
  timestamp it was being measured against. A client retrying faster than the
  cooldown locked itself out permanently rather than for one interval. Only a
  request that is actually served now starts a new window.
- **`vitals-scan` passed non-numeric model output straight through.** Its
  plausibility filter only nulled values that were numerically out of range,
  and a string fails every comparison silently, so `{"systolic": "not visible"}`
  reached the client as a string in a vitals field. Values are now discarded
  unless they are finite numbers within range. The route also had no timeout,
  unlike the other two AI routes, so a hung provider connection held the
  request open indefinitely; it now shares their `AbortController` pattern.
- **`vitals-scan` used a floating model tag.** It defaulted to
  `mistral-small-latest` while `read-labs` defaulted to `pixtral-12b-2409` from
  the *same* environment variable. In a system where every image, archive and
  dependency is pinned to a digest or checksum, one clinical behaviour could
  change without a release. Both now default to the pinned vision model.

### Changed

- **Clinical inference defaults to the EU endpoint.** `MISTRAL_API_BASE` fell
  back to `https://api.mistral.ai/v1`, so a deployment that configured nothing
  was on global inference by omission. It now defaults to
  `https://api.eu.mistral.ai/v1`. This value, not the fallback flag, is what
  decides residency — the fallback cannot even engage while the configured base
  already is the global one.
- **A regional refusal no longer silently relocates a clinical payload.** On a
  403 `regional_inference_not_allowed` this service re-sent the same payload to
  the global endpoint unconditionally. It now requires
  `MISTRAL_ALLOW_GLOBAL_FALLBACK=true`, defaulting to off. The guard already
  existed in the Hospital appliance's vendored copy of this file but had never
  been ported upstream, so the appliance failed closed while this codebase
  failed open.

### Tests

- `redactText` had **no tests at all** — the only suite touching `pii-check`
  covered `checkPII`, and the AI route's own suite mocks `redactText` to the
  identity function, so nothing ever exercised redaction against realistic
  clinical text. Added coverage for the Bulgarian and Latin regressions, for
  real names still being caught in both scripts, and for `nameHeuristic: false`
  preserving catalogue labels while still stripping every structural
  identifier.
- Added the EU-default and absent-flag cases to the Mistral suite, and ported
  the appliance's "does not silently move a clinical payload out of region"
  test upstream.

## [9.4.0] - 2026-08-29

### Changed

- Repinned to `@lospor/core` v9.4.0. No API behaviour changes: the service
  already returned a top-level `code` on a refused write and already merged a
  partial preop patch over the stored record, which is what the corrected
  clients now rely on.

### Tests

- The pediatric-to-adult correction is now pinned from the server's side, in
  both directions. A patch that merely *omits* the pediatric age leaves the
  stored `ageValue`/`ageUnit` in place, where the precise age keeps outranking
  any submitted `ageYears`, and the write is refused again on every retry — a
  test now asserts that, so the behaviour cannot be mistaken for a bug and
  "fixed" by making the merge non-partial. A patch that clears them explicitly
  with `null` is accepted, with or without a real adult age alongside it.
- Two negative tests keep the safety boundary itself unchanged: a stored or
  freshly supplied age below eighteen still refuses adult mode.
- `README-postgres-tests.md` listed four gated suites while ten exist, two of
  them behind a second flag that `npm run test:pg` does not set — so a whole
  tier of concurrency and confidentiality coverage was easy to believe was
  running. The inventory is corrected and the machine-specific clock-incident
  instructions are reduced to the general caution.

## [9.3.1] - 2026-08-24

### Changed

- Repinned to `@lospor/core` v9.3.1. No API behaviour changes: the fix is in
  the mobile/PWA client's offline-save status, not this service.
- Migrated Vitest config to ESM (`vitest.config.mts`) and declared trusted
  install scripts under npm 11's `allowScripts`.
- Durable governance evidence now commits in the same database transaction as
  account provisioning/activation, activation and recovery-link issuance,
  legal acceptance, role and institution decisions, account lifecycle and
  authority changes, research grants, and every API-owned clinical-ruleset
  lifecycle mutation. Audit failure therefore rolls the governed mutation
  back instead of leaving an unrecorded privilege or policy change.
- Audit detail is privacy-minimized and rejected when it contains credential,
  token, direct account-PII, patient-number, case-code, or raw clinical-payload
  fields. Retention anonymization is retryable per account when its durable
  evidence cannot be written.
- Bound intraoperative event provenance to the authenticated session instead of
  a caller-controlled header. Tracked sessions now distinguish `WEB`, `PWA`,
  and `NATIVE`; PWA and native writes are recorded as `mobile`, Web writes as
  `web`, and legacy sessions retain their transport-based classification only
  for their remaining eight-hour lifetime. Event add/edit/delete audit entries
  carry the same server-derived source, and the public OpenAPI contract no
  longer advertises `X-LOSPOR-Source` as writable input.
- Isolated the monitor-OCR case-authorization regression from its independent
  deployment-capability preflight. The full suite now proves both boundaries
  without relying on ambient provider configuration or leaking environment
  state between tests.
- Saved-cohort PATCH now supports optimistic concurrency through
  `expectedUpdatedAt` and returns `COHORT_CHANGED` on a stale revision. The
  patch schema no longer inherits the create schema's `PRIVATE` default, which
  previously risked changing shared visibility during an unrelated metadata
  edit.
- Kept the new administrator suspend/reactivate/restore/authority control plane
  off on the online serverless demo. Its API routes and capability now require
  both an explicit Hospital deployment and an explicit account-administration
  enable switch; clients fail closed unless the API returns `ENABLED`.
- Made the shared `AccountKind` migration safe when the Hospital 1.2
  provisioning overlay has already created the identical enum and user column.
  The shared API remains the schema owner; this only permits the documented
  deliberate upstream-to-appliance migration ordering without a duplicate-type
  failure.

### Added

- Deployment-selected login identity primitives for Hospital appliances:
  additive case-preserving `username`, lowercase appliance-global
  `usernameCanonical`, and deployment-neutral `activatedAt` fields; strict
  username-only Hospital login; unchanged public email registration,
  verification, and recovery; optional contact email with no login fallback;
  and first-administrator bootstrap support. Static and opt-in PostgreSQL tests
  cover the migration and case-insensitive uniqueness race. Hospital account
  provisioning, activation/recovery distribution, and administrator-only
  rename remain owned by the Hospital Status/API overlay and are unavailable
  on the public serverless demo.
- Clean-database provisioning for the exact canonical adult-v2 and
  pediatric-v2 baselines. LOSPOR 1.2.0 is their immutable non-login technical
  author/publisher/confirmer/selector; one serializable transaction writes and
  re-verifies publication evidence, governed selections, and bounded typed
  audit evidence. Exact retries are no-ops, while partial state, collisions,
  drift, and a different governed selection fail closed. Normal and E2E seeds
  use the same provisioner, with an explicit guarded CLI and opt-in real-
  PostgreSQL trigger/rollback coverage.
- An executable HAUD-01 governance inventory and source-discovery release gate
  now enumerate every owner privilege/lifecycle transition and bind it to its
  registered transactional action and rollback evidence. Audit-failure
  injection covers all unit-testable owner paths; the retained opt-in
  PostgreSQL suite remains the authoritative physical rollback proof. Hospital
  ownership, narrow authentication/fixture exclusions, source-only script
  limits, and the six unresolved actor-principal scripts are documented
  explicitly in `AUDIT_GOVERNANCE.md`.
- An append-only typed audit action registry with exact Bulgarian and English
  labels. `GET /v1/admin/audit-logs` returns the registry beside the page and
  accepts only an exact registered action filter, so owner clients cannot drift
  into incomplete hard-coded action menus.
- A fail-closed, non-secret support destination in `GET /v1/capabilities`.
  Deployments may advertise HTTPS help/ticketing or one bare `mailto:` mailbox;
  embedded credentials, fragments, malformed mailboxes, unsafe schemes, and
  oversized values are rejected, while preconfigured mail query content is
  stripped so clients control the reviewed diagnostic body.
- Deployment-gated clinical-administrator TOTP with a five-minute one-use
  password continuation, mandatory first-login enrollment, encrypted seeds,
  replay-safe time steps, and exactly ten hashed one-use recovery codes. The
  public demo remains unchanged unless it explicitly enables the complete MFA
  contract; readiness fails closed when a required encryption key is absent.
- Explicit account lifecycle states with separate suspension, reversible
  30-day deletion, terminal anonymization, and restoration into mandatory
  password recovery. Administrator lists expose typed state filters and the
  timestamps needed to distinguish invited, active, suspended, deletion-pending,
  and recovery-required accounts.
- Authenticated password change with current-password verification, reuse
  rejection, atomic audit, reset-token consumption, all-session revocation,
  and mandatory reauthentication.
- Server-side `AuthSession` inventory for Web and Native JWTs, including device
  label, issue/last-seen/expiry, selective revocation, and sign-out of every
  other session.
- Safe administrator succession through a distinct password-and-reason
  authority operation. Serializable last-admin checks prevent concurrent
  demotions, suspensions, deletions, or self-deletion from leaving no active
  clinical administrator. Clinical/research account-kind transitions use the
  same step-up operation, while every direct or approved Member/HOD and
  institution authority change revokes the target's prior sessions.
- Self-service first name, last name, and title correction with normalized
  display-name reconstruction and atomic changed-field audit.
- Non-sensitive authentication capabilities for self-registration, recovery
  mode, password change, and session inventory.

- Orthogonal `AccountKind` (`CLINICAL` or `RESEARCH_ONLY`) is resolved live for
  every authenticated request. Research-only accounts receive stable
  `CLINICAL_APP_FORBIDDEN` responses outside auth, account/language, legal, and
  research surfaces.
- Bulgarian-default account locale at `User.preferences.ui.locale`, exposed in
  sessions and account DTOs. Browser and native login can atomically persist an
  explicit pre-auth selector choice; ordinary preference updates remain
  available through `PATCH /v1/user`.
- Public `GET /v1/locale` exposes validated `LOSPOR_DEFAULT_LOCALE` without
  changing an account, for native clients before authentication.
- Deployment-aware, append-only Terms and Privacy evidence plus public
  `GET /v1/legal/documents?locale=bg|en`. Exact active descriptors and content
  are server-owned; incomplete bilingual configuration fails readiness.
- Immutable `Case.createdById`, separate from mutable assignee `userId`, with
  explicit read/write predicates and per-case capabilities. A same-institution
  creator retains read-only access after handover.
- Stable random `Case.researchId` pseudonyms, granular live research grants,
  and aggregate-only self-authorization lasting eight hours at most once per
  rolling 24 hours. Research APIs and OMOP mapping no longer expose operational
  case IDs or case codes.
- Immutable clinical-ruleset publication evidence with canonical before/after
  payloads, exact field-level diffs, hashes, confirmer, reason, and timestamp.
  Database triggers prevent published rules from being edited or selected
  without evidence.
- Machine-readable `clinicalAdvice`, `labImageExtraction`, and `monitorOcr`
  capabilities, each with an enabled state and stable reason. All three fail
  closed before payload processing or provider egress when the provider is not
  configured or deployment policy disables external AI; an accidentally
  supplied provider key cannot override the deployment switch.

### Changed

- Password-reset requests now always return the same HTTP 202 body for known,
  unknown, suspended, deleted, delivery-success, and delivery-failure paths.
  Reset and verification links are conditionally claimed; one concurrent
  request succeeds and all competing unused links are consumed.
- Browser session creation/deletion now requires a trusted Origin or Referer.
  A Bearer header cannot bypass this check on the cookie-setting route; native
  bearer login remains origin-independent at `/v1/auth/token`.
- Logout always expires the HttpOnly cookie but returns non-2xx when neither
  the tracked session nor legacy JTI blocklist can confirm durable revocation.
- Suspended, recovery-required, deleted, and anonymized accounts are excluded
  from colleague, handover, grant, and pending membership selection surfaces.

- Public registration requires an institution and exact Terms plus Privacy
  acceptance. Email verification activates an ordinary `MEMBER`; the generic
  administrator approval queue and endpoint are removed (old endpoints return
  explicit compatibility responses).
- Institution changes and HOD promotions now serialize on the user row. Moving
  a HOD to another institution demotes them to `MEMBER` in the same transaction
  so department-wide authority cannot move between hospitals.
- An institution HOD may widen or narrow an existing platform clinical rule,
  but cannot redefine canonical identity, units, or routes. Publication and
  selection require password re-entry plus a reason and commit their audit
  evidence atomically; no second reviewer is required. Personal rules remain
  owner-only and narrow-only.
- HOD demotion leaves every assigned case with the clinician and releases only
  locks on other clinicians' cases that depended on former department-wide
  authority. The last active clinical administrator cannot be demoted or
  converted to a research-only account.

### Migration and compatibility

- `20260823100000_pwa_session_provenance` adds `PWA` to the tracked-session
  client enum. Existing `WEB` and `NATIVE` rows are unchanged; newly created PWA
  cookie sessions carry the signed `PWA` claim used by clinical-event audit.
- `20260822150000_account_lifecycle_sessions` adds lifecycle timestamps and
  the `AuthSession` ledger. Legacy JWTs lack the new tracked-session claim and
  age out under their original eight-hour TTL; every newly issued JWT is
  selectively revocable. Legacy anonymized sentinel accounts are backfilled
  with terminal `anonymizedAt` and cannot be restored.

- Existing `RESEARCHER` roles backfill to `accountKind=RESEARCH_ONLY`; all
  others backfill to `CLINICAL`.
- Existing preferences preserve unrelated keys; missing/invalid
  `preferences.ui.locale` becomes `bg` and only case-insensitive `en` becomes
  `en`.
- No exact legal acceptance is invented from legacy timestamps. Existing users
  have no authoritative rows until they accept both active documents.
- `Case.createdById` backfills to the sender of the earliest accepted transfer,
  or the current assignee when no accepted-transfer evidence exists. If
  historical transfers allowed one creator to reuse a client draft id, both
  clinical records are retained: the earliest keeps the technical idempotency
  key and later collisions have only that key cleared before creator-scoped
  uniqueness is installed.
- Existing cases receive random, unique research pseudonyms. Existing published
  clinical presets receive deterministic legacy publication evidence before
  the database begins requiring evidence for every new publication.
- This is a coordinated, non-rolling database/API cutover: the migration drops
  the old `approvedAt` column and old API binaries must not run against the new
  schema. Take a restorable database snapshot and deploy Core/API before the
  clients that consume the new required contracts.

## [9.3.0] - 2026-08-20

### Fixed

- **A handover could make a clinician reuse a case number.** Case codes were
  derived from the highest code a clinician currently owned, and a handover
  changes what they own — so handing away your highest case lowered the ceiling
  and the next case you created took the number you had just handed over.
  Reproduced end to end: a clinician holding 2026-0001 to 0003 who hands 0003 to
  a colleague was issued 2026-0003 again. Nothing rejected it, because the
  unique constraint is `(userId, caseCode)` and the handed-over case now belongs
  to somebody else, so two different operations carried the same number on
  paper.

  Numbers now come from `CaseCodeSequence`, a counter per clinician per year
  that only ever moves forward, backfilled from what each clinician has already
  been issued. Gaps were always possible and still are — a deleted draft leaves
  one — but the code is the only link between a printed chart and its record, so
  it must never be handed out twice. A case arriving by handover also pushes the
  recipient's counter past it, since it usually keeps its number and would
  otherwise be issued again a few cases later.

- **A renumbered case could be moved into the wrong year.** Renumbering used the
  current year rather than the case's, so a pre-assessment done in December and
  accepted in January was renumbered into the recipient's *next* year — a year
  printed on the chart, and the one anyone totalling a year's work would count
  it under. Renumbering now stays inside the year the case already belongs to.

- **Three defects in the accept/decline path**, which had never run: accepting a
  case finalised while the handover sat pending was allowed, reassigning it
  underneath its own attestation; a cross-institution recipient surfaced as a
  bare 500; and nothing prevented two pending handovers on one case beyond the
  route remembering to check. All three now covered, the last by a partial
  unique index.

- **A member could not see anyone to hand a case to.** `colleagueWhereForUser`
  returned `null` for a member, and restricted a head of department to members —
  so the direction that matters most, a registrar passing a case to the
  consultant who will anaesthetise it, was not offered to either of them.

### Added

- **A member can hand a case to any colleague in their institution.** Until now
  only a head of department or an administrator could move a case, and only
  downwards. Handing a case on is an ordinary clinical act — a shift ends, or a
  pre-assessment is done days earlier by someone who will not be in that theatre
  — and refusing it did not stop it happening, it stopped the register seeing it.

  A member *asks*: the case, its number and every access rule stay exactly where
  they are until the recipient accepts, because the sender is usually still
  documenting it. A head of department *assigns*, unchanged, and it moves at
  once. The sender may withdraw an offer nobody has answered; `CANCELLED` is a
  distinct outcome from `DECLINED`, because "my colleague refused this" and "I
  thought better of it" are the two things anyone asks of a handover trail.

- `GET /v1/cases/{id}/transfers` — who has held a case and who moved it,
  readable by anyone who may open the case. The audit log has recorded this all
  along but only an administrator can read it, which answers a compliance
  question rather than a clinical one.

- `?direction=outgoing` on the pending-transfer list, so a sender can see an
  offer nobody has answered and reach the withdrawal at all.

- Audit actions `CASE_TRANSFER_REQUEST` and `CASE_TRANSFER_CANCEL`; every
  transfer action now records `fromUserId`, without which the losing owner was
  recoverable only from the transfer row.

## [9.2.2] - 2026-08-19

- **A diagnosis can be coded on a database with no imported vocabulary.**
  `scripts/seed-icd10-from-bundle.ts` fills `Icd10Code` from the offline
  vocabulary Core already ships — 16,175 codes with English and Bulgarian
  labels, the same rows the phone searches when it has no network.

  `/v1/search/icd10` reads that table and nothing else. Its two neighbours do
  not: `search/procedures` serves a bundled `pcs.json` and never touches the
  database, and `search/drugs` queries the database and falls back to a bundled
  `drugs.json` "for development databases before the Drug seed has run". ICD-10
  was the one route with no floor beneath it, so wherever the table was empty
  the diagnosis field returned nothing — and an empty dropdown reads as *no such
  code*, not *nothing is loaded*.

  Seeding rather than teaching the route a fallback keeps one code path: a
  fallback would run only where the database is empty, which is the deployment
  exercised least.

  Insert-only. An institution that has imported its approved package holds
  labels this bundle does not, and a reseed must never replace curated
  terminology with generic terminology in a table nothing validates against.
  Existing codes are left exactly as they are; `seed-vocabularies.ts` still
  upserts, so a licensed import always wins over the bundle.

## [9.2.1] - 2026-08-19

- **deepmerge-ts is held at 8.0.1.** CVE-2026-40345 is stack exhaustion from
  uncontrolled recursion: the merge functions have no cycle detection, so two
  objects that reference each other through the same property path recurse until
  the stack gives out and the process dies. Only 8.0.0 and later are patched —
  7.1.6 is not — and `@prisma/config` pins 7.1.5 exactly, so the version has to
  be forced from here.

  It arrives through `prisma.config.ts` being loaded rather than through any
  request, so nothing a clinician or an API caller can reach merges untrusted
  objects with it. The upgrade is not a judgement about that: a vulnerability
  with a fix available gets the fix, and reasoning about reachability instead is
  precisely what the appliance release policy refuses to accept.

## [9.2.0] - 2026-08-18

Five clinical-integrity fixes from an audit of the 1.0.0 appliance. They apply
to this deployment too, which is why they are here rather than in the appliance.

### Clinical record

- **Finalization records are append-only.** `CaseSnapshot` described itself as
  immutable, held `caseId @unique`, and was written with an upsert whose update
  branch replaced both the document and its timestamp. A
  finalize → unfinalize → edit → finalize cycle therefore destroyed the original
  attestation with no trace, and the surviving row kept the schemaVersion it was
  first created with over a document of a different shape.

  `CaseFinalization` appends instead: each finalization takes the next sequence,
  records who performed it, and for a correction why and which record it
  supersedes. A database trigger rejects UPDATE and DELETE, so the guarantee no
  longer depends on every future caller remembering it. Deleting the parent case
  still cascades, because that is the erasure path.

  The document is stored as text rather than JSONB. JSONB does not preserve key
  order, so a hash taken before storage could never be recomputed from what came
  back out — and an integrity check that cannot be run is worse than none.

  Existing snapshots migrate to sequence 1. `finalizedById` and `snapshotHash`
  stay null on them: those rows never recorded an actor and were never hashed,
  and a hash computed during the migration would attest to nothing while looking
  exactly like one taken at the time.

- **A case stays at the hospital that recorded it.** An administrator could
  transfer a case to a clinician at another institution, and the transfer
  rewrote the case's `institutionId` to the recipient's — so the record, the
  printed protocol and the OMOP `care_site` all said the operation had happened
  somewhere it had not.

  Cross-institution transfer is refused outright now, administrators included,
  comparing against the case's institution rather than the actor's. The
  institution is never rewritten, and the transfer helper asserts that rather
  than trusting its caller.

  Transferring a finalised case is refused as well: it is an attested record, so
  reassigning it means unfinalising it first.

### Audit

- **Audit entries commit with the acts they record.** Transfer, finalization,
  unfinalization and research access grants wrote theirs through
  `after(() => logAudit(...))` — which runs once the response has been sent,
  using a helper that swallows its own failures. An interruption between the
  commit and that callback left the change in place with nothing recording it.

  `logAuditInTransaction` writes through the caller's transaction and throws
  rather than swallowing: if the evidence cannot be written, the act it describes
  should not stand. `logAudit` remains for routine, high-volume records where
  losing an entry is survivable.

- **Every conflict override is recorded.** `forceUpdate` guarded nine conflict
  responses, and setting it erased any evidence that there had been a conflict at
  all — a colleague's edits were replaced with no error and nothing afterwards to
  show it. Any authenticated caller could set it, from the body or a header.

  The capability stays, because a queued offline save is stale by definition. It
  is named `overrideConflict` now and writes down which sections were
  overwritten, which revision the client believed it held, and which it
  discarded. Setting the flag when there was no conflict records nothing.

### Accounts

- **Deleting an account as an administrator soft-deletes it.** It was
  `prisma.user.delete()`. `Case.user` declares no `onDelete`, so Prisma defaults
  to Restrict and deleting any clinician holding a case raised a foreign-key
  error with no try/catch — an unhandled 500. The endpoint worked only for
  accounts with no clinical record.

  Where it did succeed it cascaded through nine relations, including
  `ResearchAccessGrant`, `ResearchCohort` and `ResearchExport`, destroying the
  record of what the account had been permitted to see.

  It now does what self-deletion already did: sets `deletedAt`, bumps
  `passwordChangedAt` so every existing token dies, and hands the account to the
  retention job. Until then the deletion is reversible, and the clinical records
  the account authored keep their author.

  Self-deletion was previously the only thing that set `deletedAt`, so the
  retention job had no input at all on a deployment where clinicians do not
  delete their own accounts.

- **`/v1/internal/purge-deleted` compares its bearer in constant time.** It used
  `===` while the research-export worker beside it used `timingSafeEqual` — on
  the endpoint that anonymises accounts.

### Database

Two migrations, applied on deploy:

- `20260818120000_append_only_finalization`
- `20260818160000_drop_include_exact_times`

## [9.1.1] - 2026-08-17

### Fixed

- **A clinical question answered "not asked" was rejected at the API boundary
  and dropped.**

  The request schema declared these fields as `z.boolean().optional()`, which
  accepts `undefined` and refuses `null`. 9.1.0 made the clients send an
  explicit null for an unasked question, so the lenient parser discarded every
  one of them and reported them as rejected fields.

  Nothing failed loudly. The case was created, the response was 201, and the
  answers were simply not there. The web form refused to advance past preop
  with "correct the rejected fields", and a client that ignored the rejection
  list lost the answer silently instead — which is the worse half.

  Seventeen declared fields now accept null. The RCRI, Apfel and STOP-BANG
  criteria were never declared and pass through untouched, so they were not
  affected.

  `emergencySurgery`, the "unobtainable" ticks and the other genuinely binary
  fields still refuse null, and a test pins that: a null there is a client bug
  and the API should keep saying so.

## [9.1.0] - 2026-08-16

### Changed

- Clinical yes/no questions can now record three answers: yes, no, and not
  asked. 29 columns become nullable.

  They were `Boolean @default(false)`, which cannot hold the distinction. An
  untouched field and a recorded "no" both reached the register as a documented
  negative, and on export the difference matters: a negative difficult-airway
  history is a finding, an unasked one is not, and a study that counts them
  together is counting something it did not measure.

  Existing rows are deliberately left as they are. Rewriting them to NULL would
  discard the genuine "no" answers among them, and nothing can tell those apart
  after the fact.

  `emergencySurgery` and `highRiskSurgery` stay boolean — not emergent means
  elective. So do the vitals "unobtainable" ticks and the monitoring and
  equipment flags, which are marks a clinician makes rather than questions put
  to a patient. The risk calculators still treat an unasked criterion as absent,
  since it must not count toward an RCRI, Apfel, STOP-BANG or POVOC score.

- OMOP export contract `source_version` 3.7.0 → 3.8.0.

### Fixed

- Allergies are no longer exported as drug administrations. `Medication.kind` is
  `CURRENT | ALLERGY` and the export iterated both, so a substance a patient
  reacts to was recorded as one they were given. Allergies now become
  observations.
- CARE_SITE is emitted as its own table and referenced by `care_site_id`,
  instead of the site being written onto every VISIT_OCCURRENCE as free text no
  OHDSI tool reads.
- Continuous administrations gain `drug_exposure_end_date`, paired from their
  stop events. An infusion with no end was indistinguishable from one still
  running.
- Every planned procedure is exported, not only the first.
- Intraoperative drugs resolve their ATC through the same concept pipeline as
  preoperative medications, instead of carrying the code unused beside a
  hardcoded concept id of 0.
- `drug_source_concept_id` holds a concept id or null, not the string
  `ATC:<code>`.
- Curated mappings on `CaseSelection`, `CaseComplication` and `VascularAccess`
  are read. The database held the mapping while the export said the row mapped
  to nothing.

### Added

- Airway management leaves the appliance: the device list, Cormack-Lehane grade,
  tools, per-device sizes and cuff status, DLT type/side/size, endobronchial
  size, ventilation modes, IPPV, jet ventilation and PEEP. None of it was
  exported before, so a case could say a tube was placed but not which, what
  size, or how difficult the view was.
- Placing an instrumented airway is emitted as a PROCEDURE_OCCURRENCE. A device
  is a state of the patient; putting it there is something done to them, and
  only the second belongs in a procedure count. A face mask produces no
  procedure, because nothing was placed.
- The preop findings that were read out of the database and written to no table:
  smoking, substance use, latex allergy, family anaesthesia history, dental
  state, cardiac arrhythmia, BMI, blood group and Rh, GUTA, and the airway
  examination — mouth opening, thyromental distance, neck mobility, upper lip
  bite test, retrognathia, prominent incisors and facial hair.
- MEASUREMENT gains `value_source_value`, `range_low` and `range_high`. A lab
  result with no parsed number was skipped entirely, so a culture, a dipstick or
  a blood group left no trace of having been recorded. Reference ranges now
  travel with the result: they differ by laboratory, assay and patient age, and
  "high" is not a claim an export can support without the range behind it.
- Vascular lines carry depth, lumen count and whether they were already in
  place. A pre-existing line was not placed during this case, so its procedure
  row overstated the work without that flag.
- `ConceptMappingStatus` gains `MANUALLY_CURATED` and `REJECTED`. MAPPED covered
  both an automatic match and one a human signed off; UNMAPPED covered both
  "nobody has looked" and "a candidate was rejected". A rejected mapping keeps
  its row so the rejection is remembered, but never applies its concept id.
- `mapping_summary` gains `manually_curated_rows` and `rejected_rows`.
- The procedure catalogue is seeded into the concept map. It was the one
  vocabulary the seed script never covered, so every planned procedure fell
  through to an implicit SOURCE_ONLY with no row behind it — a mapping that
  existed only as an absence.

### Migrations

- `20260816160000_tristate_clinical_questions`
- `20260816180000_concept_mapping_provenance`

Both are additive or relaxing and rewrite no data.

## [9.0.0] - 2026-08-11

### Breaking

- `/research/benchmarks` now rejects a metric it cannot plot instead of
  answering `null`. Nine of the fourteen metric ids had no evaluator; the
  endpoint accepted them, returned an empty series, and reported a real
  `caseCount` with `suppressed: false` alongside it. A client could not tell
  "nobody implemented this" from "no patients matched" or "withheld for a small
  cell size". Requests naming those nine now fail loudly.
- Requires `@lospor/core` v9.0.0, which makes
  `ResearchMetadata.supportedBenchmarkMetrics` mandatory.

### Added

- The capability response states `supportedBenchmarkMetrics`, the five metrics
  benchmarking can actually plot. `supportedMetrics` still lists all fourteen,
  which is correct — the aggregate path implements every one of them.
- OMOP observations carry `value_as_number`. Twenty-two scored variables — RCRI,
  Apfel, STOP-BANG, the Aldrete subscores and total, POVOC, COLDS, PAED, the
  paediatric pain scales, age, body surface area, duration, the fluid totals —
  were documented as numbers and written into the free-text column. The CSV
  writer now emits the column too; without that the numbers were dropped again
  at export time.
- Height and weight are exported, and every emitted variable now has a data
  dictionary entry under the name the export actually uses.

### Fixed

- The NRS pain score was emitted under OHDSI concept `3020891`, the standard
  concept for body temperature, copied from the vital map. Pooled, a pain score
  of 2 answered a temperature query as 2 °C. It now emits `0` and carries
  `LOINC:72514-3` as its source value.
- Seventeen documented ranges were narrower than the validator enforces — age
  0–120 against 149, SpO2 50–100 against 0–100, temperature 30–43 against
  25–45. A researcher filtering on the published range would have silently
  excluded real records.
- `DICTIONARY_VERSION` is 4.1.0, `source_version` 3.7.0, `schema_version` 3.6.0.

## [8.4.0] - 2026-08-06

### Changed

- `/v1/search/icd10` and `/v1/search/procedures` now rank through
  `@lospor/core/search` instead of keeping their own copies, so the offline
  vocabulary bundled into the mobile app returns identical results rather than
  similar ones.
- ICD-10 queries order by code explicitly. Without an `ORDER BY`, Postgres could
  return any rows it liked for a `take`, which made the result set
  unreproducible — and left no way to show that the offline copy agreed with it.

### Added

- `scripts/generate-vocabulary.mts` generates the offline vocabulary into
  `@lospor/core/vocabulary`, and `scripts/verify-vocabulary-parity.mts` checks a
  corpus of queries against the live database. Current result: 60/60 identical
  for ICD-10 across both languages, 20/20 identical procedure group lists.

## [8.3.2] - 2026-08-06

### Fixed

- A laboratory value the extractor could not convert is no longer labelled with
  the canonical unit. The value is still in whatever unit the report printed, so
  pairing it with the canonical one put a haematocrit of `0.41` on screen as
  `0.41 %` — a number and a unit that do not belong together, in an editable
  field a clinician would reasonably read as already reconciled. Unconverted
  rows now carry the source unit, or none when the report printed none.

## [8.3.1] - 2026-08-05

Requires `@lospor/core` v8.3.0.

### Added

- `/health/ready` reports whether this installation can send email:
  `"email": "configured" | "not-configured"`. Without a mail provider nobody can
  verify an address, and a verified address is a condition of signing in — so an
  installation with no `BREVO_API_KEY` accepts registrations and then strands
  every one of them. That failure was invisible: a warning in the logs nobody
  reads, and a 201 to the client as though all was well. Reported rather than
  enforced, because verifying accounts by hand is a legitimate deployment; only
  whether a key is present is disclosed, never the key.

## [8.3.0] - 2026-08-05

Requires `@lospor/core` v8.3.0.

### Added

- **Changing institution is a request that somebody decides.**
  `POST /v1/user/institution-request` files one; `GET /v1/admin/institution-requests`
  is the queue; `POST /v1/admin/institution-requests/{id}` approves or rejects.
  The queue is scoped to the institution being *joined*, not the one being left —
  approving is what lets a head of department see the newcomer's cases, so it is
  the receiving department that decides. A head of a different institution gets
  404 rather than 403, so they learn nothing about requests that are not theirs.
- **Leaving applies at once.** A move to `no-institution` needs nobody's
  approval: it grants no one anything, and requiring the hospital's permission to
  stop working there would trap people in a department they have left. Recorded
  as a self-resolved request and audited as `INSTITUTION_CHANGE_SELF_LEAVE`.
- `scripts/bootstrap-admin.ts` (`npm run bootstrap:admin`) — sets role,
  approval and email verification together, and refuses if an administrator
  already exists.

### Fixed

- **A departmental drug-profile edit could not be saved at all.** The authoring
  scope guard compared canonical units with `!==` and route units as raw JSON
  text. Units are objects, so the first compared references and the second
  compared key *order* — which zod rewrites on every save. An untouched unit
  therefore always looked changed, and an institution or personal ruleset was
  refused with "canonical units are fixed by the platform ruleset" whether it
  was widening a dose or narrowing one. Both now compare by a key-sorted
  canonical form.
- **A partial Aldrete score was summed with the missing components counted as
  zero.** One component recorded as 2 was stored as a total of 2/10 — a patient
  documented as apnoeic and unresponsive. `mapPostop` now uses core's rule: no
  total until all five are assessed.
- **A fresh installation could not sign anyone in.** Sign-in required
  `approvedAt`, which only an administrator could set, and there was no
  administrator. Approval is no longer a sign-in gate; email verification is.
- **Finalisation checked that a preoperative record existed, and nothing more.**
  A draft with only an id could be finalised through the API while every client
  refused to. It now validates the record and returns every blocker in
  `blockers[]` rather than only the first.
- **A case no longer follows its author between hospitals.** The
  head-of-department scope carried an owner fallback, so moving a clinician
  handed their entire history to the new department's head. A head now matches
  on institution alone, in the query and in both in-memory access checks.

### Changed

- **Registration requires `institutionId`.** Every account belongs to an
  institution; "Без институция" (`no-institution`) is the answer when none of the
  listed hospitals fit. Breaking for any client that omits the field.
- Granting head of department is refused with 422 for an institution that cannot
  have one.

### Database

Three migrations, applied automatically by the production build:

- `20260805120000_institution_change_request` — the request table.
- `20260805140000_no_institution_backfill` — creates "Без институция" and moves
  users with no institution into it.
- `20260805160000_no_institution_case_backfill` — the same for cases, so the
  column stops carrying two ways of saying the same thing. Visibility is
  unchanged: that institution has no head of department, so those cases stay
  with their author and with administrators exactly as they did.

## [8.2.1] - 2026-08-05

Requires `@lospor/core` v8.2.1.

### Changed

- Repinned to `@lospor/core` v8.2.1. No API behaviour changes: the fix is in
  measurement display, which the API does not use.

## [8.2.0] - 2026-08-05

Security and access-control fixes, and the dose calculation is brought under the
authoring scope guard.

Requires `@lospor/core` v8.2.0.

**Includes 8.1.0, which was never deployed** — its pull request was not merged,
so production remained on 8.0.0 with `@lospor/core` v8.0.0. Pediatric mode
therefore becomes active with this release, given `PEDIATRIC_MODE_ENABLED=true`.

### Fixed

- CORS and CSRF no longer fail open. `allowedCorsOrigin` returns `null` rather
  than falling back to the first configured origin, and the header is omitted
  entirely when no origin matches. With no trusted origins configured, CSRF
  checking now fails closed in production instead of being skipped. Preview
  deployments are correctly treated as non-production: they set
  `NODE_ENV=production`, which the old check read as live.
- Research and OMOP CSV exports neutralise formula cells. A value beginning
  `=`, `+`, `-`, `@`, tab or carriage return is prefixed with an apostrophe, so
  a spreadsheet renders it as text instead of executing it.
- AI request logs no longer carry clinical free text.
- A case is scoped to the institution it was performed at, not to wherever its
  author currently works. A head of department moving hospitals previously took
  visibility of their old cases with them.
- An unapproved account cannot sign in. Approval was checked nowhere, so it
  governed only whether someone appeared in colleague lists; and verifying an
  email address also set `approvedAt`, meaning clicking the link in your own
  inbox approved your own account. Institution is no longer self-editable
  through the self-service patch endpoint.
- The authoring scope guard now covers the dose calculation. It protected drug
  identity, display names, units, routes, slider bounds and concentrations, but
  not the arithmetic that turns a weight into milligrams: an institution or a
  member could multiply a per-kilogram dose tenfold, switch ideal to total body
  weight, delete a dose ceiling, invent quick doses, stretch an age band to
  birth or eighteen years, or give an automatic dose to a drug the platform
  ruleset withheld. All follow the rule the sliders already did — narrow, never
  widen. A department may still prescribe less, cap harder, remove quick doses,
  narrow a band and withdraw a drug; and a withheld drug may still be shown for
  manual entry, because a register has to record a drug that was given.

### Changed

- `PEDIATRIC_DRUG_DOSE` is rejected for authoring; see core v8.2.0. Stored rules
  of that kind still read, and none exist.
- Destructive maintenance scripts require `LOSPOR_ALLOW_PROTECTED_DB` to name
  the target Supabase project before they will touch a protected database.

## [8.1.0] - 2026-08-04

Pediatric dosing cleared for production.

Requires `@lospor/core` v8.1.0, in which `PEDIATRIC_PRODUCTION_READY` is `true`.

### Changed

- Pediatric case mutations are no longer rejected with
  `503 PEDIATRIC_MODE_DISABLED` once `PEDIATRIC_MODE_ENABLED=true` is set in the
  production environment. Both are required: the reviewed clinical manifest in
  core, and the deployment flag. Setting either alone leaves pediatric mode off.
- `clinicalRulesVersion` stamped on pediatric doses is now
  `2026.08.04-release.1`, from core — previously it read `…-draft.1`.

### Tests

- The pediatric gate test now passes `productionReady` explicitly for each case,
  so it pins the gate's logic rather than the current value of the shipped
  constant, and does not need rewriting whenever the clinical sign-off changes.
  A separate case records the current sign-off, so reversing it is deliberate
  and visible.

## [8.0.0] - 2026-08-04

First stable release. Adds pediatric clinical mode, the clinical-ruleset API,
and dose provenance.

Requires `@lospor/core` v8.0.0.

### Added

- Pediatric clinical mode on `Case`, with research-grade age capture.
- `ClinicalPreset` and `ClinicalPresetRule`, plus the selection tables backing
  the PLATFORM / INSTITUTION / USER ruleset hierarchy.
- Authoring scope guard. Below PLATFORM a ruleset may adjust presentation --
  ranges, quick values, display names -- but not schema: no new drugs, units,
  routes or concentrations, and a slider may narrow but never widen. Keeping
  authored rules inside the canonical vocabulary is what keeps the recorded data
  research-capable.
- `CaseEvent` records which rule and preset produced a dose and on what weight
  basis, so an administration stays reproducible after the ruleset moves on.
- Guarded scripts to create, publish, verify and prune platform rulesets, each
  refusing to run against a production-like database.

### Fixed

- Removed the `lospor-standard-v1` placeholder preset that the ruleset
  migrations seeded. It was created `PUBLISHED` with no rules to satisfy the
  NOT NULL foreign keys being added, then selected for every institution. Since
  preset resolution takes the first `PUBLISHED` preset from
  `[user, institution, platform]` and does not check whether it has rules, that
  left every institution resolving pediatric dosing to an empty ruleset — and a
  real ruleset published at platform scope could not have overridden it, because
  institution selections win. Found by restoring the production backup and
  running the migrations against it.

### Migrations

Ten migrations, all additive relative to v7.3.2: every `DROP COLUMN` in this
batch removes a column added earlier in the same batch, and no new `NOT NULL`
column lacks a default. A rollback to v7.3.2 therefore needs no schema
downgrade -- though cases recorded in pediatric mode will not be understood by
a v7.3.2 client.

## [7.3.2] - 2026-07-28

### Fixed

- Web timetable reconciliation and projection now use the same locked database
  transaction as the section save, preventing self-deadlock and outliving writes.
- Added a real-PostgreSQL route regression that verifies section data, event
  rows, projection, and revisions commit together within a bounded time.
## [7.3.1] - 2026-07-28

### Fixed

- API health, capabilities, research metadata, personal archives, research
  export records, and OpenAPI now derive the release version from one canonical
  package value.
- Added regression coverage that prevents public and persisted API metadata
  from drifting behind future releases.
## [7.3.0] - 2026-07-28

### Fixed

- Database row locks now serialize case finalization with all section and event
  writes, preventing completed cases from diverging from their snapshots.
- Research export manifests track parent, event, relational, and section
  revisions so child-row changes cannot pass snapshot validation.

### Changed

- Research exports accept finalized-only cohorts, map each OMOP page once, and
  remove private working files after artifact generation.
- Generated artifacts expire after the configured retention period while their
  immutable checksum, row count, source version, and audit history remain.
- Prisma runtime, PostgreSQL adapter, and generator are pinned to 7.9.1.

## [7.2.1] - 2026-07-27

### Security

- Updated Next.js and its PostCSS/Sharp runtime chain to patched versions.
- Refreshed transitive dependencies so the API reports zero npm audit findings.
- Moved CI and the cross-repository release gate to Node.js 24 actions.

## [7.2.0] - 2026-07-27

### Fixed

- Research permissions retain action-specific institution scopes, preventing
  inspection or export rights from escaping through a broader query grant.
- Aggregate-only requests never query or return pseudonymous case rows.
- Query, comparison, benchmark, distribution, and quality responses apply one
  small-cell policy using valid denominators and complementary binary counts.

### Added

- Immutable background research exports with transactionally captured and
  hashed case revisions, visible source-drift failure, checksummed artifacts,
  filesystem and S3-compatible storage adapters, lease recovery, failure-
  isolated bounded workers, and separate-table OMOP CSV ZIP files.
- Typed research OpenAPI request/response contracts and real PostgreSQL tests
  for lock concurrency, mixed institutional grants, revocation, and immutable
  artifact downloads.

### Changed

- Reusable OMOP selection/redaction logic now lives in the API service layer.

## [7.1.0] - 2026-07-27

### Added

- Governed `/v1/research/*` endpoints for cohorts, comparison, quality,
  benchmarks, pseudonymous case review, exports, saved cohorts, and access
  grants, with complete OpenAPI coverage and audit logging.
- Additive persistence for research grants, saved cohort definitions, and
  export history.

### Changed

- Research and clinical DTOs carry stable codes with canonical bilingual
  display metadata from Core.
- CSRF and CORS policy supports the explicitly configured standalone Database
  origin without weakening production origin checks.
- The cross-repository release gate now verifies the standalone Browser.

## [7.0.1] - 2026-07-25

- Case editing leases now use one atomic PostgreSQL compare-and-set operation,
  so simultaneous devices cannot both be told they own the same lock.
- OMOP exports refuse batches above 5000 cases with an explicit incomplete
  response instead of silently truncating valid-looking research data.
- Personal account exports are complete streamed ZIP archives with manifests,
  cursor-paged cases, audit history, role requests, and transfer history.
- OpenAPI now explicitly contracts every supported route, admin operation,
  health endpoint, and internal job; route/contract drift fails generation.
- Email-verification links now return users to the configured web application
  after the dedicated API verifies the token, instead of redirecting to a
  nonexistent page on the API host.
- Vercel preview builds no longer require production database credentials or
  run database migrations; production deployments still run `migrate deploy`.
- CI now runs migrations and lock concurrency tests against PostgreSQL, with a
  selectable cross-repository release gate for Core, API, web, PWA/mobile, and
  docs.

## [7.0.0] - 2026-07-25

### Added

- First release of the dedicated LOSPOR database and HTTP service.
- Versioned `/v1` routes for cases, authentication, account management,
  clinical libraries, search, AI, PDF generation, audit, OMOP, and
  administration.
- Process and database health checks, capability discovery, request IDs,
  generated OpenAPI, CORS/CSRF handling, and first-party bearer/cookie
  authentication.
- Standalone Node output for future institution-hosted deployment.

### Changed

- Prisma, PostgreSQL access, migrations, email, AI providers, audit
  persistence, OMOP export, and maintenance jobs move out of the web
  repository and into this service.
- English procedure search remains available when the interface language is
  Bulgarian; Bulgarian ICD-10 search continues to use its localized catalog.

### Release

- Deploy this service before web and PWA.
- The intended production origin is `https://api.lospor.org`.
- No new V7 database migration is required. The deployment still runs
  `prisma migrate deploy` to verify tracked migration state.
