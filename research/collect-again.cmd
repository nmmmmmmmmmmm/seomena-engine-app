@echo off
rem Audits the clinic websites of our own list once more, with the engine of this folder. The first results stay as they are. Double-click it.
setlocal
set "FIRST=%LOCALAPPDATA%\seomena-research"
set "SEOMENA_RESEARCH_DIR=%LOCALAPPDATA%\seomena-research-again"
set "SEOMENA_RESEARCH_OUT=%~dp0data-list-again"
if not exist "%FIRST%\code\node_modules\electron\dist" goto run
if exist "%SEOMENA_RESEARCH_DIR%\code\node_modules" goto run
echo Copying the installed packages, so that nothing has to be downloaded again ...
robocopy "%FIRST%\code\node_modules" "%SEOMENA_RESEARCH_DIR%\code\node_modules" /E /NFL /NDL /NJH /NJS /NP >nul
copy /y "%FIRST%\code\installed.txt" "%SEOMENA_RESEARCH_DIR%\code\" >nul
:run
call "%~dp0collect-list.cmd"
