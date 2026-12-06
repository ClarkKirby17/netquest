# Run from your project root (e.g. D:\nq2) in PowerShell.
# Removes the module-quiz pages and code. Database tables and past quiz attempts are NOT touched.
Remove-Item -Recurse -Force -LiteralPath "src/app/(app)/student/quizzes"
Remove-Item -Recurse -Force -LiteralPath "src/app/(app)/admin/quizzes"
Remove-Item -Recurse -Force -LiteralPath "src/app/(app)/instructor/quizzes"
Remove-Item -Recurse -Force -LiteralPath "src/components/quiz"
Remove-Item -Force -LiteralPath "src/lib/quiz.ts"
Remove-Item -Force -LiteralPath "src/lib/quiz-actions.ts"
Remove-Item -Recurse -Force -LiteralPath ".next" -ErrorAction SilentlyContinue
Write-Host "Quiz files removed. Now unzip phase-5.zip and run: npm run build"
