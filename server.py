import sqlite3
import json
import os
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import urlparse, parse_qs

DB_NAME = 'kaoyan.db'
PORT = 9600

VALID_STUDY_STATUS = ['全职', '在职']
VALID_SUBJECTS = ['政治', '英语', '数学', '专业课']
SCORE_RANGES = {
    'politics': (0, 100),
    'english': (0, 100),
    'math': (0, 150),
    'specialized': (0, 150)
}

def validate_study_status(status):
    if status not in VALID_STUDY_STATUS:
        raise ValueError(f'备考状态必须是以下值之一: {", ".join(VALID_STUDY_STATUS)}')

def validate_subject(subject):
    if subject not in VALID_SUBJECTS:
        raise ValueError(f'辅导科目必须是以下值之一: {", ".join(VALID_SUBJECTS)}')

def validate_score(field, value):
    min_val, max_val = SCORE_RANGES[field]
    if not (min_val <= value <= max_val):
        field_name = {
            'politics': '政治',
            'english': '英语',
            'math': '数学',
            'specialized': '专业课'
        }[field]
        raise ValueError(f'{field_name}分数必须在 {min_val}-{max_val} 之间')

def init_db():
    conn = sqlite3.connect(DB_NAME)
    c = conn.cursor()
    
    c.execute('''CREATE TABLE IF NOT EXISTS students (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        phone TEXT NOT NULL,
        target_school TEXT NOT NULL,
        target_major TEXT NOT NULL,
        study_status TEXT NOT NULL CHECK(study_status IN ('全职', '在职'))
    )''')
    
    c.execute('''CREATE TABLE IF NOT EXISTS teachers (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        subject TEXT NOT NULL CHECK(subject IN ('政治', '英语', '数学', '专业课'))
    )''')
    
    c.execute('''CREATE TABLE IF NOT EXISTS exams (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        student_id INTEGER NOT NULL,
        exam_date TEXT NOT NULL,
        politics INTEGER NOT NULL DEFAULT 0,
        english INTEGER NOT NULL DEFAULT 0,
        math INTEGER NOT NULL DEFAULT 0,
        specialized INTEGER NOT NULL DEFAULT 0,
        total INTEGER NOT NULL DEFAULT 0,
        FOREIGN KEY (student_id) REFERENCES students(id)
    )''')
    
    conn.commit()
    conn.close()

class RequestHandler(BaseHTTPRequestHandler):
    def send_json(self, data, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.end_headers()
        self.wfile.write(json.dumps(data, ensure_ascii=False).encode('utf-8'))
    
    def send_html(self, content, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(content.encode('utf-8'))
    
    def send_css(self, content, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'text/css; charset=utf-8')
        self.end_headers()
        self.wfile.write(content.encode('utf-8'))
    
    def send_js(self, content, status=200):
        self.send_response(status)
        self.send_header('Content-Type', 'application/javascript; charset=utf-8')
        self.end_headers()
        self.wfile.write(content.encode('utf-8'))
    
    def get_body(self):
        length = int(self.headers.get('Content-Length', 0))
        if length == 0:
            return {}
        body = self.rfile.read(length)
        return json.loads(body.decode('utf-8'))
    
    def do_OPTIONS(self):
        self.send_json({'ok': True})
    
    def do_GET(self):
        parsed = urlparse(self.path)
        path = parsed.path
        params = parse_qs(parsed.query)
        
        if path == '/' or path == '/index.html':
            with open('index.html', 'r', encoding='utf-8') as f:
                self.send_html(f.read())
            return
        
        if path == '/style.css':
            with open('style.css', 'r', encoding='utf-8') as f:
                self.send_css(f.read())
            return
        
        if path == '/app.js':
            with open('app.js', 'r', encoding='utf-8') as f:
                self.send_js(f.read())
            return
        
        conn = sqlite3.connect(DB_NAME)
        conn.row_factory = sqlite3.Row
        c = conn.cursor()
        
        try:
            if path == '/api/students':
                c.execute('SELECT * FROM students ORDER BY id DESC')
                rows = c.fetchall()
                self.send_json([dict(r) for r in rows])
            
            elif path == '/api/teachers':
                c.execute('SELECT * FROM teachers ORDER BY id DESC')
                rows = c.fetchall()
                self.send_json([dict(r) for r in rows])
            
            elif path == '/api/exams':
                student_id = params.get('student_id', [None])[0]
                if student_id:
                    c.execute('''
                        SELECT exams.*, students.name as student_name 
                        FROM exams JOIN students ON exams.student_id = students.id 
                        WHERE exams.student_id = ? 
                        ORDER BY exam_date DESC
                    ''', (student_id,))
                else:
                    c.execute('''
                        SELECT exams.*, students.name as student_name 
                        FROM exams JOIN students ON exams.student_id = students.id 
                        ORDER BY exam_date DESC
                    ''')
                rows = c.fetchall()
                self.send_json([dict(r) for r in rows])
            
            elif path == '/api/progress':
                student_id = params.get('student_id', [None])[0]
                if not student_id:
                    self.send_json({'error': '缺少 student_id'}, 400)
                    return
                
                c.execute('''
                    SELECT * FROM exams 
                    WHERE student_id = ? 
                    ORDER BY exam_date DESC 
                    LIMIT 3
                ''', (student_id,))
                rows = c.fetchall()
                self.send_json([dict(r) for r in rows])
            
            elif path == '/api/monthly-ranking':
                month = params.get('month', [None])[0]
                if not month:
                    from datetime import datetime
                    month = datetime.now().strftime('%Y-%m')
                
                c.execute('''
                    SELECT 
                        students.id as student_id,
                        students.name as student_name,
                        AVG(exams.total) as avg_total,
                        COUNT(exams.id) as exam_count
                    FROM exams 
                    JOIN students ON exams.student_id = students.id
                    WHERE substr(exams.exam_date, 1, 7) = ?
                    GROUP BY exams.student_id
                    ORDER BY avg_total DESC
                ''', (month,))
                rows = c.fetchall()
                self.send_json([dict(r) for r in rows])
            
            else:
                self.send_json({'error': 'Not Found'}, 404)
        
        except Exception as e:
            self.send_json({'error': str(e)}, 500)
        finally:
            conn.close()
    
    def do_POST(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = self.get_body()
        
        conn = sqlite3.connect(DB_NAME)
        c = conn.cursor()
        
        try:
            if path == '/api/students':
                validate_study_status(data['study_status'])
                c.execute('''
                    INSERT INTO students (name, phone, target_school, target_major, study_status)
                    VALUES (?, ?, ?, ?, ?)
                ''', (data['name'], data['phone'], data['target_school'], 
                      data['target_major'], data['study_status']))
                conn.commit()
                self.send_json({'id': c.lastrowid, **data})
            
            elif path == '/api/teachers':
                validate_subject(data['subject'])
                c.execute('''
                    INSERT INTO teachers (name, subject)
                    VALUES (?, ?)
                ''', (data['name'], data['subject']))
                conn.commit()
                self.send_json({'id': c.lastrowid, **data})
            
            elif path == '/api/exams':
                politics = int(data.get('politics', 0))
                english = int(data.get('english', 0))
                math = int(data.get('math', 0))
                specialized = int(data.get('specialized', 0))
                validate_score('politics', politics)
                validate_score('english', english)
                validate_score('math', math)
                validate_score('specialized', specialized)
                total = politics + english + math + specialized
                c.execute('''
                    INSERT INTO exams (student_id, exam_date, politics, english, math, specialized, total)
                    VALUES (?, ?, ?, ?, ?, ?, ?)
                ''', (data['student_id'], data['exam_date'], 
                      politics, english, math, specialized, total))
                conn.commit()
                self.send_json({'id': c.lastrowid, 'total': total, **data})
            
            else:
                self.send_json({'error': 'Not Found'}, 404)
        
        except ValueError as e:
            conn.rollback()
            self.send_json({'error': str(e)}, 400)
        except Exception as e:
            conn.rollback()
            self.send_json({'error': str(e)}, 500)
        finally:
            conn.close()
    
    def do_PUT(self):
        parsed = urlparse(self.path)
        path = parsed.path
        data = self.get_body()
        
        conn = sqlite3.connect(DB_NAME)
        c = conn.cursor()
        
        try:
            if path.startswith('/api/students/'):
                sid = path.split('/')[-1]
                validate_study_status(data['study_status'])
                c.execute('''
                    UPDATE students SET name=?, phone=?, target_school=?, target_major=?, study_status=?
                    WHERE id=?
                ''', (data['name'], data['phone'], data['target_school'], 
                      data['target_major'], data['study_status'], sid))
                conn.commit()
                self.send_json({'id': sid, **data})
            
            elif path.startswith('/api/teachers/'):
                tid = path.split('/')[-1]
                validate_subject(data['subject'])
                c.execute('''
                    UPDATE teachers SET name=?, subject=?
                    WHERE id=?
                ''', (data['name'], data['subject'], tid))
                conn.commit()
                self.send_json({'id': tid, **data})
            
            elif path.startswith('/api/exams/'):
                eid = path.split('/')[-1]
                politics = int(data.get('politics', 0))
                english = int(data.get('english', 0))
                math = int(data.get('math', 0))
                specialized = int(data.get('specialized', 0))
                validate_score('politics', politics)
                validate_score('english', english)
                validate_score('math', math)
                validate_score('specialized', specialized)
                total = politics + english + math + specialized
                c.execute('''
                    UPDATE exams SET student_id=?, exam_date=?, politics=?, english=?, math=?, specialized=?, total=?
                    WHERE id=?
                ''', (data['student_id'], data['exam_date'], 
                      politics, english, math, specialized, total, eid))
                conn.commit()
                self.send_json({'id': eid, 'total': total, **data})
            
            else:
                self.send_json({'error': 'Not Found'}, 404)
        
        except ValueError as e:
            conn.rollback()
            self.send_json({'error': str(e)}, 400)
        except Exception as e:
            conn.rollback()
            self.send_json({'error': str(e)}, 500)
        finally:
            conn.close()
    
    def do_DELETE(self):
        parsed = urlparse(self.path)
        path = parsed.path
        
        conn = sqlite3.connect(DB_NAME)
        c = conn.cursor()
        
        try:
            if path.startswith('/api/students/'):
                sid = path.split('/')[-1]
                c.execute('DELETE FROM exams WHERE student_id=?', (sid,))
                c.execute('DELETE FROM students WHERE id=?', (sid,))
                conn.commit()
                self.send_json({'ok': True})
            
            elif path.startswith('/api/teachers/'):
                tid = path.split('/')[-1]
                c.execute('DELETE FROM teachers WHERE id=?', (tid,))
                conn.commit()
                self.send_json({'ok': True})
            
            elif path.startswith('/api/exams/'):
                eid = path.split('/')[-1]
                c.execute('DELETE FROM exams WHERE id=?', (eid,))
                conn.commit()
                self.send_json({'ok': True})
            
            else:
                self.send_json({'error': 'Not Found'}, 404)
        
        except Exception as e:
            conn.rollback()
            self.send_json({'error': str(e)}, 500)
        finally:
            conn.close()
    
    def log_message(self, format, *args):
        pass

if __name__ == '__main__':
    init_db()
    print(f'服务器启动: http://localhost:{PORT}')
    server = HTTPServer(('localhost', PORT), RequestHandler)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\n服务器已停止')
        server.server_close()
