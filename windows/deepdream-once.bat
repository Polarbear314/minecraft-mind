@echo off
rem One-off scheduled deep dream (MindBot). Safe to delete after it has run.
cd /d C:\Users\hrisch\Documents\minecraft-mind\agent
call "C:\Program Files\nodejs\npm.cmd" run deepdream >> ..\logs\deepdream-scheduled.log 2>&1
