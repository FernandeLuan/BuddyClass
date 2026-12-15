import { readFileSync } from "node:fs";

const dataDrivenScreens = [
  "src/platform/mobile/screens/admin/ActivitiesPage.tsx",
  "src/platform/mobile/screens/admin/ClassesPage.tsx",
  "src/platform/mobile/screens/admin/FinancePage.tsx",
  "src/platform/mobile/screens/admin/HomePage.tsx",
  "src/platform/mobile/screens/admin/PaymentSettingsPage.tsx",
  "src/platform/mobile/screens/admin/StudentsPage.tsx",
  "src/platform/mobile/screens/student/StudentAreaPage.tsx",
  "src/platform/mobile/screens/student/StudentFinancePage.tsx",
];

const errors = [];
for (const file of dataDrivenScreens) {
  const source = readFileSync(file, "utf8");
  if (/from\s+["'][^"']*\/lib\/supabase(?:\.ts)?["']/.test(source)) {
    errors.push(file + ": screen imports the Supabase client directly; move data access to src/features.");
  }
  if (/\bsupabase\s*\.\s*(?:from|rpc|functions)\s*\(/.test(source)) {
    errors.push(file + ": screen performs a Supabase query or mutation directly.");
  }
}

if (errors.length) {
  console.error("Buddy Class architecture boundary validation failed:");
  for (const error of errors) console.error(" - " + error);
  process.exitCode = 1;
} else {
  console.log("Validated " + dataDrivenScreens.length + " data-driven screens: database access stays in feature data modules.");
}
