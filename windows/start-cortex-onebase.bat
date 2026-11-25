@echo off
rem Plan v1 (docs/plan-v1.md): ONE open base model, Qwen3-1.7B (Apache-2.0), for all three layers.
rem Survival, Gather and Make are asked through their own LoRA adapter views (survivala, gathera, makea)
rem on it (agent\src\cortex\layer_service.py). The old three-model launcher is start-cortex.bat (rollback).
start "Minecraft Mind - CORTEX (one base)" cmd /k "cd /d "%~dp0..\agent" && .venv-laya\Scripts\python src\cortex\layer_service.py --layers gather"
