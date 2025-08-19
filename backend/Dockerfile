# Stage 1: Build the application with a full Node.js image
FROM node:22-alpine AS build

# Set the working directory inside the container
WORKDIR /app

# Copy package.json and package-lock.json to leverage Docker cache
# This ensures that npm install is only run when dependencies change
COPY package*.json ./

# Install application dependencies
RUN npm install

# Copy the rest of the application source code
COPY . .

# Stage 2: Create a smaller, production-ready image
FROM node:22-alpine AS production

# Set the working directory
WORKDIR /app

# Copy only the necessary files from the build stage
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/server.js .

# Expose the port your application will listen on.
# Cloud Run automatically sets the PORT environment variable.
EXPOSE 8080

# The command to start the server.
# It is important that your server.js listens on process.env.PORT.
CMD ["node", "server.js"]
