FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY src ./src
COPY public ./public
COPY supabase ./supabase
COPY .env.example ./.env.example

ENV NODE_ENV=production
ENV PORT=5004
ENV HOST=0.0.0.0

EXPOSE 5004
CMD ["node", "src/server.js"]
