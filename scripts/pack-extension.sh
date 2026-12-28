#!/bin/sh
# Package the extension for download from the site.
cd "$(dirname "$0")/../extension" && rm -f ../frontend/public/internai-copilot.zip && mkdir -p ../frontend/public && zip -qr -X ../frontend/public/internai-copilot.zip . -x ".*"
