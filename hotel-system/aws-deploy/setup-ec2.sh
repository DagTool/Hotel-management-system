#!/bin/bash

# --- AUTOMATIC EC2 PROVISIONING SCRIPT FOR HOTEL MICROSERVICES ---
# This script installs Docker, Docker Compose v2, Nginx, and Certbot on Ubuntu Server.

# Exit immediately if a command exits with a non-zero status
set -e

echo "=========================================================="
echo "    STARTING AWS EC2 ENVIRONMENT PROVISIONING SCRIPT"
echo "=========================================================="
echo "Updating apt repositories..."
sudo apt update -y

echo "Installing prerequisite packages..."
sudo apt install -y \
    apt-transport-https \
    ca-certificates \
    curl \
    software-properties-common \
    gnupg \
    lsb-release

echo "Setting up Docker official GPG key and repository..."
sudo mkdir -p /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg --yes

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(lsb_release -cs) stable" | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

echo "Installing Docker Engine and plugins..."
sudo apt update -y
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-compose-plugin

echo "Enabling and starting Docker service..."
sudo systemctl enable docker
sudo systemctl start docker

echo "Adding current user '$USER' to the docker group..."
sudo usermod -aG docker $USER

echo "Installing Nginx and Certbot for SSL management..."
sudo apt install -y nginx certbot python3-certbot-nginx

echo "Configuring firewall settings (allowing HTTP/HTTPS/SSH)..."
# UFW setup (if active)
sudo ufw allow 'Nginx Full'
sudo ufw allow 22/tcp

echo "=========================================================="
echo "    PROVISIONING COMPLETE!"
echo "=========================================================="
echo "Please log out of your SSH session and log back in, or run:"
echo "   newgrp docker"
echo "to apply group membership changes without reconnecting."
echo ""
echo "Next step: Configure Nginx using 'aws-deploy/nginx.conf' and run certbot!"
