from flask import Flask, request, jsonify, g, send_from_directory
from flask_cors import CORS
import sqlite3
import os
import random
import time

app = Flask(__name__, static_folder='static', static_url_path='/static', template_folder='templates')
CORS(app)

DATABASE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'studysync.db')

# ─── Database helpers ───────────────────────────────────────────────

def get_db():
    db = getattr(g, '_database', None)
    if db is None:
        db = g._database = sqlite3.connect(DATABASE)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys = ON")
    return db

@app.teardown_appcontext
def close_connection(exception):
    db = getattr(g, '_database', None)
    if db is not None:
        db.close()

def init_db():
    with app.app_context():
        db = get_db()
        c = db.cursor()

        c.execute('''CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            email TEXT UNIQUE NOT NULL,
            password TEXT NOT NULL,
            subject TEXT DEFAULT 'General',
            level TEXT DEFAULT 'Beginner',
            availability TEXT DEFAULT 'Afternoons',
            bio TEXT DEFAULT '',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )''')

        c.execute('''CREATE TABLE IF NOT EXISTS progress (
            user_id INTEGER PRIMARY KEY,
            study_hours REAL DEFAULT 0.0,
            streak INTEGER DEFAULT 0,
            tasks_completed INTEGER DEFAULT 0,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )''')

        c.execute('''CREATE TABLE IF NOT EXISTS study_sessions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            duration_minutes REAL NOT NULL,
            session_date TEXT DEFAULT (date('now')),
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )''')

        c.execute('''CREATE TABLE IF NOT EXISTS groups_table (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            description TEXT DEFAULT '',
            icon TEXT DEFAULT '📚',
            created_by INTEGER,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (created_by) REFERENCES users(id)
        )''')

        c.execute('''CREATE TABLE IF NOT EXISTS group_members (
            group_id INTEGER,
            user_id INTEGER,
            joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (group_id, user_id),
            FOREIGN KEY (group_id) REFERENCES groups_table(id),
            FOREIGN KEY (user_id) REFERENCES users(id)
        )''')

        c.execute('''CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            completed INTEGER DEFAULT 0,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )''')

        c.execute('''CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            group_id INTEGER DEFAULT 1,
            user_id INTEGER NOT NULL,
            user_name TEXT,
            message TEXT NOT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (user_id) REFERENCES users(id)
        )''')

        # Migrate older users tables if columns missing
        try:
            c.execute("ALTER TABLE users ADD COLUMN subject TEXT DEFAULT 'General'")
        except: pass
        try:
            c.execute("ALTER TABLE users ADD COLUMN level TEXT DEFAULT 'Beginner'")
        except: pass
        try:
            c.execute("ALTER TABLE users ADD COLUMN availability TEXT DEFAULT 'Afternoons'")
        except: pass
        try:
            c.execute("ALTER TABLE users ADD COLUMN bio TEXT DEFAULT ''")
        except: pass
        try:
            c.execute("ALTER TABLE users ADD COLUMN created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP")
        except: pass

        db.commit()

# ─── Serve HTML pages ───────────────────────────────────────────────

@app.route('/')
def serve_index():
    return send_from_directory('templates', 'index.html')

@app.route('/<path:filename>')
def serve_page(filename):
    if os.path.exists(os.path.join('templates', filename)):
        return send_from_directory('templates', filename)
    return "Page not found", 404

# ─── Auth endpoints ─────────────────────────────────────────────────

@app.route('/api/register', methods=['POST'])
def register():
    data = request.get_json()
    name = data.get('name', '').strip()
    email = data.get('email', '').strip()
    password = data.get('password', '')

    if not name or not email or not password:
        return jsonify({'error': 'All fields are required'}), 400

    db = get_db()
    c = db.cursor()
    try:
        c.execute('INSERT INTO users (name, email, password) VALUES (?, ?, ?)', (name, email, password))
        db.commit()
        uid = c.lastrowid

        c.execute('INSERT INTO progress (user_id, study_hours, streak, tasks_completed) VALUES (?, ?, ?, ?)',
                  (uid, round(random.uniform(2.5, 15.0), 1), random.randint(1, 7), random.randint(3, 15)))
        db.commit()

        # Create some default tasks for the user
        default_tasks = ['Review lecture notes', 'Complete practice problems', 'Read next chapter']
        for t in default_tasks:
            c.execute('INSERT INTO tasks (user_id, title) VALUES (?, ?)', (uid, t))
        db.commit()

        return jsonify({
            'message': 'Registration successful',
            'user': {'id': uid, 'name': name, 'email': email, 'subject': 'General'}
        }), 201
    except sqlite3.IntegrityError:
        return jsonify({'error': 'Email already exists'}), 409
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/login', methods=['POST'])
def login():
    data = request.get_json()
    email = data.get('email', '').strip()
    password = data.get('password', '')

    if not email or not password:
        return jsonify({'error': 'All fields are required'}), 400

    db = get_db()
    c = db.cursor()
    c.execute('SELECT * FROM users WHERE email = ? AND password = ?', (email, password))
    user = c.fetchone()

    if user:
        # Ensure progress row exists
        c.execute('SELECT * FROM progress WHERE user_id = ?', (user['id'],))
        if not c.fetchone():
            c.execute('INSERT INTO progress (user_id, study_hours, streak, tasks_completed) VALUES (?, ?, ?, ?)',
                      (user['id'], round(random.uniform(5.0, 30.0), 1), random.randint(1, 14), random.randint(5, 30)))
            db.commit()

        return jsonify({
            'message': 'Login successful',
            'user': {
                'id': user['id'],
                'name': user['name'],
                'email': user['email'],
                'subject': user['subject'] or 'General',
                'level': user['level'] or 'Beginner',
                'bio': user['bio'] or ''
            }
        }), 200
    else:
        return jsonify({'error': 'Invalid email or password'}), 401

# ─── Profile endpoints ──────────────────────────────────────────────

@app.route('/api/profile/<int:user_id>', methods=['PUT', 'POST'])
def update_profile(user_id):
    data = request.get_json()
    subject = data.get('subject', 'General')
    level = data.get('level', 'Beginner')
    availability = data.get('availability', 'Afternoons')
    bio = data.get('bio', '')
    name = data.get('name')

    db = get_db()
    c = db.cursor()

    if name:
        c.execute('UPDATE users SET name = ?, subject = ?, level = ?, availability = ?, bio = ? WHERE id = ?',
                  (name, subject, level, availability, bio, user_id))
    else:
        c.execute('UPDATE users SET subject = ?, level = ?, availability = ?, bio = ? WHERE id = ?',
                  (subject, level, availability, bio, user_id))
    db.commit()
    return jsonify({'message': 'Profile updated'}), 200

@app.route('/api/user/<int:user_id>', methods=['GET'])
def get_user(user_id):
    db = get_db()
    c = db.cursor()
    c.execute('SELECT id, name, email, subject, level, availability, bio FROM users WHERE id = ?', (user_id,))
    user = c.fetchone()
    if user:
        return jsonify(dict(user)), 200
    return jsonify({'error': 'User not found'}), 404

# ─── Progress endpoints ─────────────────────────────────────────────

@app.route('/api/progress/<int:user_id>', methods=['GET'])
def get_progress(user_id):
    db = get_db()
    c = db.cursor()
    c.execute('SELECT study_hours, streak, tasks_completed FROM progress WHERE user_id = ?', (user_id,))
    progress = c.fetchone()
    if progress:
        return jsonify(dict(progress)), 200
    return jsonify({'study_hours': 0, 'streak': 0, 'tasks_completed': 0}), 200

@app.route('/api/progress/<int:user_id>/log', methods=['POST'])
def log_session(user_id):
    """Log a study session and update cumulative progress."""
    data = request.get_json()
    minutes = data.get('minutes', 0)

    db = get_db()
    c = db.cursor()

    # Log individual session
    c.execute('INSERT INTO study_sessions (user_id, duration_minutes) VALUES (?, ?)', (user_id, minutes))

    # Update cumulative progress
    hours = round(minutes / 60, 1)
    c.execute('SELECT * FROM progress WHERE user_id = ?', (user_id,))
    if c.fetchone():
        c.execute('UPDATE progress SET study_hours = study_hours + ? WHERE user_id = ?', (hours, user_id))
    else:
        c.execute('INSERT INTO progress (user_id, study_hours, streak, tasks_completed) VALUES (?, ?, 1, 0)',
                  (user_id, hours))

    db.commit()
    return jsonify({'message': 'Session logged', 'hours_added': hours}), 200

@app.route('/api/progress/<int:user_id>/weekly', methods=['GET'])
def get_weekly_progress(user_id):
    """Get daily study minutes for the past 7 days."""
    db = get_db()
    c = db.cursor()
    c.execute('''
        SELECT session_date, SUM(duration_minutes) as total
        FROM study_sessions
        WHERE user_id = ? AND session_date >= date('now', '-6 days')
        GROUP BY session_date
        ORDER BY session_date
    ''', (user_id,))
    rows = c.fetchall()
    result = {r['session_date']: r['total'] for r in rows}
    return jsonify(result), 200

# ─── Partners endpoint ──────────────────────────────────────────────

@app.route('/api/partners/<int:user_id>', methods=['GET'])
def get_partners(user_id):
    db = get_db()
    c = db.cursor()
    c.execute('SELECT subject FROM users WHERE id = ?', (user_id,))
    u = c.fetchone()
    subject = u['subject'] if u else 'General'

    c.execute('SELECT id, name, subject, level FROM users WHERE id != ? AND subject = ? ORDER BY RANDOM() LIMIT 3',
              (user_id, subject))
    users = c.fetchall()

    if not users:
        c.execute('SELECT id, name, subject, level FROM users WHERE id != ? ORDER BY RANDOM() LIMIT 3', (user_id,))
        users = c.fetchall()

    return jsonify([dict(u) for u in users]), 200

# ─── Groups endpoints ───────────────────────────────────────────────

@app.route('/api/groups', methods=['GET'])
def get_groups():
    db = get_db()
    c = db.cursor()
    c.execute('''
        SELECT g.*, COUNT(gm.user_id) as member_count
        FROM groups_table g
        LEFT JOIN group_members gm ON g.id = gm.group_id
        GROUP BY g.id
        ORDER BY g.created_at DESC
    ''')
    groups = c.fetchall()
    return jsonify([dict(g) for g in groups]), 200

@app.route('/api/groups', methods=['POST'])
def create_group():
    data = request.get_json()
    name = data.get('name', '').strip()
    description = data.get('description', '')
    icon = data.get('icon', '📚')
    user_id = data.get('user_id')

    if not name:
        return jsonify({'error': 'Group name is required'}), 400

    db = get_db()
    c = db.cursor()
    c.execute('INSERT INTO groups_table (name, description, icon, created_by) VALUES (?, ?, ?, ?)',
              (name, description, icon, user_id))
    gid = c.lastrowid

    if user_id:
        c.execute('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)', (gid, user_id))

    db.commit()
    return jsonify({'message': 'Group created', 'group_id': gid}), 201

@app.route('/api/groups/<int:group_id>/join', methods=['POST'])
def join_group(group_id):
    data = request.get_json()
    user_id = data.get('user_id')
    db = get_db()
    c = db.cursor()
    try:
        c.execute('INSERT INTO group_members (group_id, user_id) VALUES (?, ?)', (group_id, user_id))
        db.commit()
        return jsonify({'message': 'Joined group'}), 200
    except sqlite3.IntegrityError:
        return jsonify({'message': 'Already a member'}), 200

@app.route('/api/groups/<int:group_id>/leave', methods=['POST'])
def leave_group(group_id):
    data = request.get_json()
    user_id = data.get('user_id')
    db = get_db()
    c = db.cursor()
    c.execute('DELETE FROM group_members WHERE group_id = ? AND user_id = ?', (group_id, user_id))
    db.commit()
    return jsonify({'message': 'Left group'}), 200

@app.route('/api/groups/user/<int:user_id>', methods=['GET'])
def get_user_groups(user_id):
    db = get_db()
    c = db.cursor()
    c.execute('''
        SELECT g.*, COUNT(gm2.user_id) as member_count
        FROM groups_table g
        JOIN group_members gm ON g.id = gm.group_id AND gm.user_id = ?
        LEFT JOIN group_members gm2 ON g.id = gm2.group_id
        GROUP BY g.id
    ''', (user_id,))
    groups = c.fetchall()
    return jsonify([dict(g) for g in groups]), 200

# ─── Tasks endpoints ────────────────────────────────────────────────

@app.route('/api/tasks/<int:user_id>', methods=['GET'])
def get_tasks(user_id):
    db = get_db()
    c = db.cursor()
    c.execute('SELECT * FROM tasks WHERE user_id = ? ORDER BY created_at DESC', (user_id,))
    tasks = c.fetchall()
    return jsonify([dict(t) for t in tasks]), 200

@app.route('/api/tasks', methods=['POST'])
def create_task():
    data = request.get_json()
    user_id = data.get('user_id')
    title = data.get('title', '').strip()

    if not title:
        return jsonify({'error': 'Task title required'}), 400

    db = get_db()
    c = db.cursor()
    c.execute('INSERT INTO tasks (user_id, title) VALUES (?, ?)', (user_id, title))
    db.commit()
    return jsonify({'message': 'Task created', 'task_id': c.lastrowid}), 201

@app.route('/api/tasks/<int:task_id>/toggle', methods=['PUT'])
def toggle_task(task_id):
    db = get_db()
    c = db.cursor()
    c.execute('UPDATE tasks SET completed = NOT completed WHERE id = ?', (task_id,))
    db.commit()

    # Count total completed for this user
    c.execute('SELECT user_id FROM tasks WHERE id = ?', (task_id,))
    row = c.fetchone()
    if row:
        uid = row['user_id']
        c.execute('SELECT COUNT(*) as cnt FROM tasks WHERE user_id = ? AND completed = 1', (uid,))
        cnt = c.fetchone()['cnt']
        c.execute('UPDATE progress SET tasks_completed = ? WHERE user_id = ?', (cnt, uid))
        db.commit()

    return jsonify({'message': 'Task toggled'}), 200

@app.route('/api/tasks/<int:task_id>', methods=['DELETE'])
def delete_task(task_id):
    db = get_db()
    c = db.cursor()
    c.execute('DELETE FROM tasks WHERE id = ?', (task_id,))
    db.commit()
    return jsonify({'message': 'Task deleted'}), 200

# ─── Chat endpoints ─────────────────────────────────────────────────

@app.route('/api/chat/<int:group_id>', methods=['GET'])
def get_chat(group_id):
    db = get_db()
    c = db.cursor()
    c.execute('''
        SELECT cm.*, u.name as user_name
        FROM chat_messages cm
        LEFT JOIN users u ON cm.user_id = u.id
        WHERE cm.group_id = ?
        ORDER BY cm.created_at ASC
        LIMIT 100
    ''', (group_id,))
    msgs = c.fetchall()
    return jsonify([dict(m) for m in msgs]), 200

@app.route('/api/chat/<int:group_id>', methods=['POST'])
def post_chat(group_id):
    data = request.get_json()
    user_id = data.get('user_id')
    message = data.get('message', '').strip()
    user_name = data.get('user_name', 'Anonymous')

    if not message:
        return jsonify({'error': 'Message is empty'}), 400

    db = get_db()
    c = db.cursor()
    c.execute('INSERT INTO chat_messages (group_id, user_id, user_name, message) VALUES (?, ?, ?, ?)',
              (group_id, user_id, user_name, message))
    db.commit()
    return jsonify({'message': 'Sent', 'id': c.lastrowid}), 201

# ─── Users list ──────────────────────────────────────────────────────

@app.route('/api/users', methods=['GET'])
def get_users():
    db = get_db()
    c = db.cursor()
    c.execute('SELECT id, name, email, subject, level FROM users')
    users = c.fetchall()
    return jsonify([dict(u) for u in users]), 200

# ─── Seed some default groups ───────────────────────────────────────

def seed_defaults():
    with app.app_context():
        db = get_db()
        c = db.cursor()
        c.execute('SELECT COUNT(*) as cnt FROM groups_table')
        if c.fetchone()['cnt'] == 0:
            defaults = [
                ('Web Dev Mastery', 'Discussing React, Node.js, and modern CSS.', '💻'),
                ('Algorithms 101', 'Weekly leetcode challenges and prep.', '📐'),
                ('Data Science Hub', 'Machine learning, stats, and Python.', '📊'),
            ]
            for name, desc, icon in defaults:
                c.execute('INSERT INTO groups_table (name, description, icon) VALUES (?, ?, ?)',
                          (name, desc, icon))
            db.commit()

# ─── Main ────────────────────────────────────────────────────────────

if __name__ == '__main__':
    init_db()
    seed_defaults()
    print("\n  🚀 StudySync is running at http://localhost:5000\n")
    app.run(host='0.0.0.0', debug=True, port=5000)
