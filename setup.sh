#!/bin/bash

echo "Setting up Daily Story Bot..."

# Check if Node.js is installed
if ! command -v node &> /dev/null
then
    echo "Node.js is not installed. Please install Node.js (v18+) to run this project."
    exit 1
fi

# Install dependencies
echo "Installing dependencies..."
npm install

# Setup .env file
if [ ! -f .env ]; then
    echo "Creating .env file from .env.example..."
    cp .env.example .env
    echo "Please update the .env file with your GEMINI_API_KEY."
else
    echo ".env file already exists."
fi

echo "Setup complete!"
echo ""
echo "Next steps:"
echo "1. Edit .env and add your GEMINI_API_KEY (and optional AGE_BAND / GEMINI_MODEL)."
echo "2. Run 'npm start' to generate a story locally (email delivery runs in GitHub Actions)."
echo "3. Run 'npm run build:site' to generate the static web archive in _site/."
