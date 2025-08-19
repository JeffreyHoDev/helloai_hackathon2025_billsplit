# Stage 1: Build the React application
FROM node:22-alpine AS builder

# Set the working directory
WORKDIR /app

# Copy package.json and package-lock.json
COPY package*.json ./

# Install dependencies
RUN npm install

# Copy the rest of the application source code
COPY . .

# Build the React app for production
# Any environment variables starting with REACT_APP_ must be passed during this build
RUN npm run build

# Stage 2: Serve the built application with Nginx
FROM nginx:alpine AS production-stage

# Copy the custom Nginx configuration file
COPY nginx.conf /etc/nginx/nginx.conf

# Copy the static assets from the builder stage to the Nginx public directory
COPY --from=builder /app/build /usr/share/nginx/html

# Expose port 80, the default for web traffic
EXPOSE 80

# The command to start Nginx, which is its default CMD
CMD ["nginx", "-g", "daemon off;"]
