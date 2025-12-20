# Khetan Family Tree

A strictly patrilineal family tree application built with Django and Vanilla JavaScript. This project visualizes family lineage starting from a root ancestor, with a focus on father-to-child relationships.

## Features

- **Strict Patrilineal Structure**: The tree is built purely on father-child links. Children are only attached to their fathers.
- **Simplified Spouse Display**: Spouses are treated as visual metadata. They appear as a tooltip when hovering over a male family member's card (e.g., "w/ Wife Name").
- **Dynamic Tree Visualization**: Custom JavaScript implementation to render the tree structure with connectors.
- **Interactive UI**:
    - **Dark/Light Mode**: Toggleable theme.
    - **Add/Edit Members**: Modals to manage family members.
    - **Conditional Inputs**: "Spouse Name" field only appears when adding a Male member.
- **Date Formatting**: Displays "YYYY - Present" or "YYYY - YYYY" ranges.

## Tech Stack

- **Backend**: Django (Python)
- **Database**: PostgreSQL
- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **Deployment**: Configured for standard Django deployment.

## Local Setup

1.  **Clone the repository:**
    ```bash
    git clone https://github.com/phantomhieve/family-tree.git
    cd family-tree
    ```

2.  **Create and activate a virtual environment:**
    ```bash
    python -m venv venv
    source venv/bin/activate  # On Windows: venv\Scripts\activate
    ```

3.  **Install dependencies:**
    ```bash
    pip install -r requirements.txt
    ```

4.  **Configure Database:**
    Ensure you have a PostgreSQL server running. You can configure the connection via environment variables or use the defaults (localhost:5432, user: postgres).

    Example `.env` (optional):
    ```
    DB_NAME=family_tree
    DB_USER=your_user
    DB_PASSWORD=your_password
    ```

5.  **Run Migrations:**
    ```bash
    python manage.py migrate
    ```

6.  **Create Superuser:**
    ```bash
    python manage.py createsuperuser
    ```

7.  **Run Server:**
    ```bash
    python manage.py runserver
    ```

    Visit `http://127.0.0.1:8000` to view the application.

## Usage

- **Login**: Use the superuser account to log in.
- **Add Root**: Add the first male ancestor.
- **Build Tree**: Add children to male members. Spouses can be added by editing a male member or during creation.

## License

Private / Custom.
