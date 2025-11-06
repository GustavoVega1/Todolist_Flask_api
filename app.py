from flask import Flask, render_template, request, jsonify
import pymysql
from datetime import datetime
import os
from contextlib import contextmanager

app = Flask(__name__)

MYSQL_CONFIG = {
    'host': 'localhost',
    'user': 'root',
    'password': '',
    'database': 'todo_app',
    'charset': 'utf8mb4',
    'cursorclass': pymysql.cursors.DictCursor
}

@contextmanager
def get_db_connection():
    connection = pymysql.connect(**MYSQL_CONFIG)
    try:
        yield connection
    finally:
        connection.close()

def init_db():
    try:
        temp_config = MYSQL_CONFIG.copy()
        temp_config.pop('database')
        
        with pymysql.connect(**temp_config) as connection:
            with connection.cursor() as cursor:
                cursor.execute("CREATE DATABASE IF NOT EXISTS todo_app")
                cursor.execute("USE todo_app")
                
                cursor.execute('''
                    CREATE TABLE IF NOT EXISTS todos (
                        id INT AUTO_INCREMENT PRIMARY KEY,
                        task VARCHAR(255) NOT NULL,
                        description TEXT,
                        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                        due_date DATE,
                        priority ENUM('low', 'medium', 'high') DEFAULT 'medium',
                        completed BOOLEAN DEFAULT FALSE,
                        category ENUM('personal', 'work', 'health', 'shopping', 'other') DEFAULT 'personal'
                    )
                ''')
                
                cursor.execute("SELECT COUNT(*) as count FROM todos")
                result = cursor.fetchone()
                
                if result['count'] == 0:
                    sample_todos = [
                        ('Comprar víveres', 'Leche, huevos, pan', '2024-12-31', 'high', 'personal'),
                        ('Reunión con equipo', 'Preparar presentación', '2024-12-20', 'medium', 'work'),
                        ('Ir al gimnasio', 'Cardio y pesas', '2024-12-15', 'low', 'health')
                    ]
                    
                    for task, desc, due_date, priority, category in sample_todos:
                        cursor.execute(
                            'INSERT INTO todos (task, description, due_date, priority, category) VALUES (%s, %s, %s, %s, %s)',
                            (task, desc, due_date, priority, category)
                        )
                
                connection.commit()
                print("Base de datos MySQL inicializada con datos de ejemplo")
                
    except Exception as e:
        print(f"Error inicializando la base de datos: {e}")

@app.route('/')
def index():
    return render_template('index.html')



@app.route('/api/todos', methods=['GET'])
def get_todos():
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            # Filtros
            filter_completed = request.args.get('completed')
            filter_category = request.args.get('category')
            filter_priority = request.args.get('priority')
            
            query = 'SELECT * FROM todos WHERE 1=1'
            params = []
            
            if filter_completed:
                query += ' AND completed = %s'
                params.append(filter_completed.lower() == 'true')
            
            if filter_category and filter_category != 'all':
                query += ' AND category = %s'
                params.append(filter_category)
            
            if filter_priority and filter_priority != 'all':
                query += ' AND priority = %s'
                params.append(filter_priority)
            
            query += ' ORDER BY completed, FIELD(priority, "high", "medium", "low"), created_at DESC'
            
            cursor.execute(query, params)
            todos = cursor.fetchall()
            
            # Convertir datetime a string para JSON
            for todo in todos:
                if todo['created_at']:
                    todo['created_at'] = todo['created_at'].isoformat()
                if todo['due_date']:
                    todo['due_date'] = todo['due_date'].isoformat()
            
            return jsonify(todos)

@app.route('/api/todos/<int:todo_id>', methods=['GET'])
def get_todo(todo_id):
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            todo = cursor.fetchone()
            
            if todo is None:
                return jsonify({'error': 'Todo no encontrado'}), 404
            
            # Convertir datetime a string
            if todo['created_at']:
                todo['created_at'] = todo['created_at'].isoformat()
            if todo['due_date']:
                todo['due_date'] = todo['due_date'].isoformat()
            
            return jsonify(todo)

@app.route('/api/todos', methods=['POST'])
def create_todo():
    data = request.get_json()
    
    if not data or not data.get('task'):
        return jsonify({'error': 'La tarea es requerida'}), 400
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute('''
                INSERT INTO todos (task, description, due_date, priority, category, completed)
                VALUES (%s, %s, %s, %s, %s, %s)
            ''', (
                data['task'],
                data.get('description', ''),
                data.get('due_date'),
                data.get('priority', 'medium'),
                data.get('category', 'personal'),
                data.get('completed', False)
            ))
            
            todo_id = cursor.lastrowid
            conn.commit()
            
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            new_todo = cursor.fetchone()
            
            # Convertir datetime a string
            if new_todo['created_at']:
                new_todo['created_at'] = new_todo['created_at'].isoformat()
            if new_todo['due_date']:
                new_todo['due_date'] = new_todo['due_date'].isoformat()
            
            return jsonify(new_todo), 201

@app.route('/api/todos/<int:todo_id>', methods=['PUT'])
def update_todo(todo_id):
    data = request.get_json()
    
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            todo = cursor.fetchone()
            
            if todo is None:
                return jsonify({'error': 'Todo no encontrado'}), 404
            
            cursor.execute('''
                UPDATE todos 
                SET task = %s, description = %s, due_date = %s, priority = %s, category = %s, completed = %s
                WHERE id = %s
            ''', (
                data.get('task', todo['task']),
                data.get('description', todo['description']),
                data.get('due_date', todo['due_date']),
                data.get('priority', todo['priority']),
                data.get('category', todo['category']),
                data.get('completed', todo['completed']),
                todo_id
            ))
            
            conn.commit()
            
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            updated_todo = cursor.fetchone()
            
            # Convertir datetime a string
            if updated_todo['created_at']:
                updated_todo['created_at'] = updated_todo['created_at'].isoformat()
            if updated_todo['due_date']:
                updated_todo['due_date'] = updated_todo['due_date'].isoformat()
            
            return jsonify(updated_todo)

@app.route('/api/todos/<int:todo_id>/toggle', methods=['PATCH'])
def toggle_todo(todo_id):
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            todo = cursor.fetchone()
            
            if todo is None:
                return jsonify({'error': 'Todo no encontrado'}), 404
            
            cursor.execute(
                'UPDATE todos SET completed = %s WHERE id = %s',
                (not todo['completed'], todo_id)
            )
            
            conn.commit()
            
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            updated_todo = cursor.fetchone()
            
            # Convertir datetime a string
            if updated_todo['created_at']:
                updated_todo['created_at'] = updated_todo['created_at'].isoformat()
            if updated_todo['due_date']:
                updated_todo['due_date'] = updated_todo['due_date'].isoformat()
            
            return jsonify(updated_todo)

@app.route('/api/todos/<int:todo_id>', methods=['DELETE'])
def delete_todo(todo_id):
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT * FROM todos WHERE id = %s', (todo_id,))
            todo = cursor.fetchone()
            
            if todo is None:
                return jsonify({'error': 'Todo no encontrado'}), 404
            
            cursor.execute('DELETE FROM todos WHERE id = %s', (todo_id,))
            conn.commit()
            
            return jsonify({'message': 'Todo eliminado correctamente'})

# GET - Estadísticas
@app.route('/api/stats', methods=['GET'])
def get_stats():
    with get_db_connection() as conn:
        with conn.cursor() as cursor:
            cursor.execute('SELECT COUNT(*) as total FROM todos')
            total = cursor.fetchone()['total']
            
            cursor.execute('SELECT COUNT(*) as completed FROM todos WHERE completed = 1')
            completed = cursor.fetchone()['completed']
            pending = total - completed
            
            # Por categoría
            cursor.execute('''
                SELECT category, COUNT(*) as count 
                FROM todos 
                GROUP BY category
            ''')
            categories_result = cursor.fetchall()
            categories = {item['category']: item['count'] for item in categories_result}
            
            # Por prioridad
            cursor.execute('''
                SELECT priority, COUNT(*) as count 
                FROM todos 
                GROUP BY priority
            ''')
            priorities_result = cursor.fetchall()
            priorities = {item['priority']: item['count'] for item in priorities_result}
            
            return jsonify({
                'total': total,
                'completed': completed,
                'pending': pending,
                'completion_rate': round((completed / total * 100) if total > 0 else 0, 1),
                'categories': categories,
                'priorities': priorities
            })

# Ruta de salud para verificar conexión
@app.route('/api/health', methods=['GET'])
def health_check():
    try:
        with get_db_connection() as conn:
            with conn.cursor() as cursor:
                cursor.execute('SELECT 1 as status')
                result = cursor.fetchone()
                return jsonify({
                    'status': 'healthy',
                    'database': 'connected',
                    'timestamp': datetime.now().isoformat()
                })
    except Exception as e:
        return jsonify({
            'status': 'unhealthy',
            'database': 'disconnected',
            'error': str(e)
        }), 500

if __name__ == '__main__':
    MYSQL_CONFIG.update({
        'host': os.getenv('MYSQL_HOST', 'localhost'),
        'user': os.getenv('MYSQL_USER', 'root'),
        'password': os.getenv('MYSQL_PASSWORD', ''),
        'database': os.getenv('MYSQL_DATABASE', 'todo_app')
    })
    
    init_db()
    app.run(debug=True, host='0.0.0.0', port=5000)