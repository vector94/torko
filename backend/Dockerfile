FROM python:3.11-slim

# Install Java (for CK jar) and git (for cloning repos)
RUN apt-get update && apt-get install -y --no-install-recommends \
    default-jdk-headless \
    git \
    curl \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app

# Download CK jar
RUN curl -fSL \
    "https://github.com/mauricioaniche/ck/releases/download/v0.7.0/ck-0.7.0-SNAPSHOT-jar-with-dependencies.jar" \
    -o /app/tools/ck.jar

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

# SQLite data volume
VOLUME ["/data"]

ENV DB_PATH=/data/torko.db \
    WORK_DIR=/tmp/torko \
    CK_JAR=/app/tools/ck.jar

EXPOSE 8000

CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
