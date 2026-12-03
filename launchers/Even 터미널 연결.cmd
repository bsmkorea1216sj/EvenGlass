@echo off
chcp 65001 >nul
title Even Terminal
echo == Node.js 버전 확인 (22.19.0 이상 필요) ==
node --version || (echo Node.js가 없습니다. https://nodejs.org 에서 LTS 설치 후 다시 실행하세요. & pause & exit /b 1)
echo.
echo == Even Terminal 설치/업데이트 ==
call npm install -g @evenrealities/even-terminal@latest || (echo 설치 실패. 위 메시지를 알려 주세요. & pause & exit /b 1)
call even-terminal --version
echo.
echo == Even Terminal 실행: 아래 QR을 Even 앱 호스트 설정에서 스캔하세요 (URL/토큰도 표시됨) ==
echo == 이 창을 닫으면 연결이 끊깁니다 ==
call even-terminal
pause
