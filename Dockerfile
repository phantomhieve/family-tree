FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1

WORKDIR /app

# Install runtime dependencies
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt

# Copy application source
COPY manage.py /app/
COPY config /app/config
COPY core /app/core
COPY static /app/static
COPY templates /app/templates

# Collect compressed static assets at image build time (zero runtime write needed)
RUN SECRET_KEY=build-only-placeholder DEBUG=True python manage.py collectstatic --noinput

# Run strictly as unprivileged UID/GID 1000
RUN groupadd -g 1000 app && useradd -u 1000 -g 1000 -s /sbin/nologin -M app \
    && chown -R 1000:1000 /app
USER 1000:1000

EXPOSE 8000

CMD ["gunicorn", "--workers", "2", "--threads", "2", "--bind", "0.0.0.0:8000", "--timeout", "60", "--access-logfile", "-", "--error-logfile", "-", "config.wsgi:application"]
