const API_BASE = '';
let editingId = null;
let currentFormType = null;
let allStudents = [];

document.addEventListener('DOMContentLoaded', () => {
    initTabs();
    loadStudents();
    loadTeachers();
    loadExams();
    loadStudentSelects();
    setDefaultMonth();
});

function initTabs() {
    const tabs = document.querySelectorAll('.tab-btn');
    tabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.dataset.tab;
            switchTab(tabName);
        });
    });
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tab === tabName);
    });
    document.querySelectorAll('.tab-content').forEach(content => {
        content.classList.toggle('active', content.id === tabName);
    });
    if (tabName === 'ranking') {
        loadRanking();
    }
}

async function apiRequest(url, method = 'GET', data = null) {
    const options = {
        method,
        headers: {
            'Content-Type': 'application/json',
        },
    };
    if (data) {
        options.body = JSON.stringify(data);
    }
    const response = await fetch(`${API_BASE}${url}`, options);
    if (!response.ok) {
        let errorMsg = `HTTP error! status: ${response.status}`;
        try {
            const errorData = await response.json();
            if (errorData?.error) {
                errorMsg = errorData.error;
            }
        } catch (e) {}
        const error = new Error(errorMsg);
        error.response = response;
        throw error;
    }
    return await response.json();
}

async function loadStudents() {
    try {
        const students = await apiRequest('/api/students');
        allStudents = students;
        renderStudentsTable(students);
    } catch (error) {
        console.error('加载学员失败:', error);
        alert('加载学员数据失败');
    }
}

function renderStudentsTable(students) {
    const tbody = document.querySelector('#studentsTable tbody');
    if (students.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" class="empty-hint">暂无学员数据</td></tr>';
        return;
    }
    tbody.innerHTML = students.map(s => `
        <tr>
            <td>${s.id}</td>
            <td>${escapeHtml(s.name)}</td>
            <td>${escapeHtml(s.phone)}</td>
            <td>${escapeHtml(s.target_school)}</td>
            <td>${escapeHtml(s.target_major)}</td>
            <td><span class="status-tag ${s.study_status}">${s.study_status}</span></td>
            <td>
                <button class="btn-edit" onclick="editStudent(${s.id})">编辑</button>
                <button class="btn-danger" onclick="deleteStudent(${s.id})">删除</button>
            </td>
        </tr>
    `).join('');
}

function showStudentForm(student = null) {
    currentFormType = 'student';
    editingId = student ? student.id : null;
    document.getElementById('modalTitle').textContent = student ? '编辑学员' : '添加学员';
    
    const fields = document.getElementById('formFields');
    fields.innerHTML = `
        <div class="form-group">
            <label>姓名 <span class="required">*</span></label>
            <input type="text" name="name" required value="${student ? escapeHtml(student.name) : ''}" placeholder="请输入姓名">
        </div>
        <div class="form-group">
            <label>手机 <span class="required">*</span></label>
            <input type="tel" name="phone" required value="${student ? escapeHtml(student.phone) : ''}" placeholder="请输入手机号">
        </div>
        <div class="form-group">
            <label>报考学校 <span class="required">*</span></label>
            <input type="text" name="target_school" required value="${student ? escapeHtml(student.target_school) : ''}" placeholder="请输入报考学校">
        </div>
        <div class="form-group">
            <label>目标专业 <span class="required">*</span></label>
            <input type="text" name="target_major" required value="${student ? escapeHtml(student.target_major) : ''}" placeholder="请输入目标专业">
        </div>
        <div class="form-group">
            <label>备考状态 <span class="required">*</span></label>
            <select name="study_status" required>
                <option value="全职" ${student && student.study_status === '全职' ? 'selected' : ''}>全职</option>
                <option value="在职" ${student && student.study_status === '在职' ? 'selected' : ''}>在职</option>
            </select>
        </div>
    `;
    showModal();
}

async function editStudent(id) {
    const student = allStudents.find(s => s.id === id);
    if (student) {
        showStudentForm(student);
    }
}

async function deleteStudent(id) {
    if (!confirm('确定要删除该学员吗？相关的考试记录也会被删除。')) return;
    try {
        await apiRequest(`/api/students/${id}`, 'DELETE');
        loadStudents();
        loadStudentSelects();
        loadExams();
    } catch (error) {
        console.error('删除学员失败:', error);
        alert('删除失败');
    }
}

async function loadTeachers() {
    try {
        const teachers = await apiRequest('/api/teachers');
        renderTeachersTable(teachers);
    } catch (error) {
        console.error('加载老师失败:', error);
        alert('加载老师数据失败');
    }
}

function renderTeachersTable(teachers) {
    const tbody = document.querySelector('#teachersTable tbody');
    if (teachers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-hint">暂无老师数据</td></tr>';
        return;
    }
    tbody.innerHTML = teachers.map(t => `
        <tr>
            <td>${t.id}</td>
            <td>${escapeHtml(t.name)}</td>
            <td><span class="subject-tag ${t.subject}">${t.subject}</span></td>
            <td>
                <button class="btn-edit" onclick="editTeacher(${t.id}, '${escapeHtml(t.name)}', '${t.subject}')">编辑</button>
                <button class="btn-danger" onclick="deleteTeacher(${t.id})">删除</button>
            </td>
        </tr>
    `).join('');
}

function showTeacherForm(teacher = null) {
    currentFormType = 'teacher';
    editingId = teacher ? teacher.id : null;
    document.getElementById('modalTitle').textContent = teacher ? '编辑老师' : '添加老师';
    
    const fields = document.getElementById('formFields');
    fields.innerHTML = `
        <div class="form-group">
            <label>姓名 <span class="required">*</span></label>
            <input type="text" name="name" required value="${teacher ? escapeHtml(teacher.name) : ''}" placeholder="请输入姓名">
        </div>
        <div class="form-group">
            <label>负责科目 <span class="required">*</span></label>
            <select name="subject" required>
                <option value="政治" ${teacher && teacher.subject === '政治' ? 'selected' : ''}>政治</option>
                <option value="英语" ${teacher && teacher.subject === '英语' ? 'selected' : ''}>英语</option>
                <option value="数学" ${teacher && teacher.subject === '数学' ? 'selected' : ''}>数学</option>
                <option value="专业课" ${teacher && teacher.subject === '专业课' ? 'selected' : ''}>专业课</option>
            </select>
        </div>
    `;
    showModal();
}

function editTeacher(id, name, subject) {
    showTeacherForm({ id, name, subject });
}

async function deleteTeacher(id) {
    if (!confirm('确定要删除该老师吗？')) return;
    try {
        await apiRequest(`/api/teachers/${id}`, 'DELETE');
        loadTeachers();
    } catch (error) {
        console.error('删除老师失败:', error);
        alert('删除失败');
    }
}

async function loadExams() {
    try {
        const studentId = document.getElementById('examFilter').value;
        const url = studentId ? `/api/exams?student_id=${studentId}` : '/api/exams';
        const exams = await apiRequest(url);
        renderExamsTable(exams);
    } catch (error) {
        console.error('加载考试记录失败:', error);
        alert('加载考试记录失败');
    }
}

function renderExamsTable(exams) {
    const tbody = document.querySelector('#examsTable tbody');
    if (exams.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" class="empty-hint">暂无考试记录</td></tr>';
        return;
    }
    tbody.innerHTML = exams.map(e => `
        <tr>
            <td>${e.id}</td>
            <td>${escapeHtml(e.student_name)}</td>
            <td>${e.exam_date}</td>
            <td>${e.politics}</td>
            <td>${e.english}</td>
            <td>${e.math}</td>
            <td>${e.specialized}</td>
            <td><span class="total-score">${e.total}</span></td>
            <td>
                <button class="btn-edit" onclick="editExam(${e.id})">编辑</button>
                <button class="btn-danger" onclick="deleteExam(${e.id})">删除</button>
            </td>
        </tr>
    `).join('');
}

function loadStudentSelects() {
    const options = allStudents.map(s => `<option value="${s.id}">${escapeHtml(s.name)}</option>`).join('');
    document.getElementById('examFilter').innerHTML = '<option value="">全部学员</option>' + options;
    document.getElementById('progressStudent').innerHTML = '<option value="">请选择学员</option>' + options;
}

function showExamForm(exam = null) {
    currentFormType = 'exam';
    editingId = exam ? exam.id : null;
    document.getElementById('modalTitle').textContent = exam ? '编辑成绩' : '添加成绩';
    
    const studentOptions = allStudents.map(s => 
        `<option value="${s.id}" ${exam && exam.student_id === s.id ? 'selected' : ''}>${escapeHtml(s.name)}</option>`
    ).join('');
    
    const today = new Date().toISOString().split('T')[0];
    
    const fields = document.getElementById('formFields');
    fields.innerHTML = `
        <div class="form-group">
            <label>学员 <span class="required">*</span></label>
            <select name="student_id" required>
                <option value="">请选择学员</option>
                ${studentOptions}
            </select>
        </div>
        <div class="form-group">
            <label>考试日期 <span class="required">*</span></label>
            <input type="date" name="exam_date" required value="${exam ? exam.exam_date : today}">
        </div>
        <div class="score-row">
            <div class="form-group">
                <label>政治 (0-100)</label>
                <input type="number" name="politics" min="0" max="100" value="${exam ? exam.politics : 0}" placeholder="0-100">
            </div>
            <div class="form-group">
                <label>英语 (0-100)</label>
                <input type="number" name="english" min="0" max="100" value="${exam ? exam.english : 0}" placeholder="0-100">
            </div>
            <div class="form-group">
                <label>数学 (0-150)</label>
                <input type="number" name="math" min="0" max="150" value="${exam ? exam.math : 0}" placeholder="0-150">
            </div>
            <div class="form-group">
                <label>专业课 (0-150)</label>
                <input type="number" name="specialized" min="0" max="150" value="${exam ? exam.specialized : 0}" placeholder="0-150">
            </div>
        </div>
    `;
    showModal();
}

async function editExam(id) {
    try {
        const exams = await apiRequest('/api/exams');
        const exam = exams.find(e => e.id === id);
        if (exam) {
            showExamForm(exam);
        }
    } catch (error) {
        console.error('获取考试记录失败:', error);
    }
}

async function deleteExam(id) {
    if (!confirm('确定要删除该考试记录吗？')) return;
    try {
        await apiRequest(`/api/exams/${id}`, 'DELETE');
        loadExams();
    } catch (error) {
        console.error('删除考试记录失败:', error);
        alert('删除失败');
    }
}

async function handleFormSubmit(event) {
    event.preventDefault();
    const form = event.target;
    const formData = new FormData(form);
    const data = {};
    formData.forEach((value, key) => {
        if (['politics', 'english', 'math', 'specialized', 'student_id'].includes(key)) {
            data[key] = parseInt(value) || 0;
        } else {
            data[key] = value;
        }
    });
    
    try {
        if (currentFormType === 'student') {
            if (editingId) {
                await apiRequest(`/api/students/${editingId}`, 'PUT', data);
            } else {
                await apiRequest('/api/students', 'POST', data);
            }
            loadStudents();
            loadStudentSelects();
        } else if (currentFormType === 'teacher') {
            if (editingId) {
                await apiRequest(`/api/teachers/${editingId}`, 'PUT', data);
            } else {
                await apiRequest('/api/teachers', 'POST', data);
            }
            loadTeachers();
        } else if (currentFormType === 'exam') {
            if (editingId) {
                await apiRequest(`/api/exams/${editingId}`, 'PUT', data);
            } else {
                await apiRequest('/api/exams', 'POST', data);
            }
            loadExams();
        }
        
        closeModal();
    } catch (error) {
        console.error('保存失败:', error);
        alert(error.message);
    }
}

async function loadProgress() {
    const studentId = document.getElementById('progressStudent').value;
    const container = document.getElementById('progressContainer');
    
    if (!studentId) {
        container.innerHTML = '<p class="empty-hint">请选择学员查看最近三次模拟考成绩对比</p>';
        return;
    }
    
    try {
        const exams = await apiRequest(`/api/progress?student_id=${studentId}`);
        if (exams.length === 0) {
            container.innerHTML = '<p class="empty-hint">该学员暂无考试记录</p>';
            return;
        }
        
        const student = allStudents.find(s => s.id === parseInt(studentId));
        const examsReversed = [...exams].reverse();
        
        let cardsHtml = `<h3 style="margin-bottom: 10px; color: #333;">${student ? escapeHtml(student.name) : ''} - 最近三次模拟考对比</h3>`;
        if (exams.length < 3) {
            cardsHtml += `<p style="margin-bottom: 20px; color: #667eea; font-size: 14px;">📝 当前仅有 ${exams.length} 次模拟考记录</p>`;
        }
        cardsHtml += '<div class="progress-cards">';
        
        examsReversed.forEach((exam, index) => {
            const trend = getTrend(examsReversed, index);
            cardsHtml += `
                <div class="progress-card">
                    <h3>第${index + 1}次 (${exam.exam_date})</h3>
                    <div class="score-item">
                        <span class="score-label">政治</span>
                        <span class="score-value">${exam.politics} ${trend.politics}</span>
                    </div>
                    <div class="score-item">
                        <span class="score-label">英语</span>
                        <span class="score-value">${exam.english} ${trend.english}</span>
                    </div>
                    <div class="score-item">
                        <span class="score-label">数学</span>
                        <span class="score-value">${exam.math} ${trend.math}</span>
                    </div>
                    <div class="score-item">
                        <span class="score-label">专业课</span>
                        <span class="score-value">${exam.specialized} ${trend.specialized}</span>
                    </div>
                    <div class="score-item" style="margin-top: 8px; padding-top: 8px; border-top: 2px solid #e8e8e8;">
                        <span class="score-label">总分</span>
                        <span class="score-value total">${exam.total} ${trend.total}</span>
                    </div>
                </div>
            `;
        });
        
        cardsHtml += '</div>';
        container.innerHTML = cardsHtml;
    } catch (error) {
        console.error('加载进步统计失败:', error);
        container.innerHTML = '<p class="empty-hint">加载失败</p>';
    }
}

function getTrend(exams, currentIndex) {
    const result = {
        politics: '',
        english: '',
        math: '',
        specialized: '',
        total: ''
    };
    
    if (currentIndex === 0) return result;
    
    const prev = exams[currentIndex - 1];
    const curr = exams[currentIndex];
    
    const subjects = ['politics', 'english', 'math', 'specialized', 'total'];
    subjects.forEach(subject => {
        const diff = curr[subject] - prev[subject];
        if (diff > 0) {
            result[subject] = `<span class="trend-up">↑${diff}</span>`;
        } else if (diff < 0) {
            result[subject] = `<span class="trend-down">↓${Math.abs(diff)}</span>`;
        } else {
            result[subject] = `<span class="trend-stable">→</span>`;
        }
    });
    
    return result;
}

function setDefaultMonth() {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    document.getElementById('rankingMonth').value = month;
}

async function loadRanking() {
    try {
        const month = document.getElementById('rankingMonth').value;
        const ranking = await apiRequest(`/api/monthly-ranking?month=${month}`);
        renderRankingTable(ranking);
    } catch (error) {
        console.error('加载排行失败:', error);
        alert('加载排行数据失败');
    }
}

function renderRankingTable(ranking) {
    const tbody = document.querySelector('#rankingTable tbody');
    if (ranking.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" class="empty-hint">本月暂无考试记录</td></tr>';
        return;
    }
    tbody.innerHTML = ranking.map((r, index) => {
        const rankClass = index < 3 ? `rank-${index + 1}` : 'rank-other';
        const avg = parseFloat(r.avg_total).toFixed(1);
        return `
            <tr>
                <td><span class="rank-badge ${rankClass}">${index + 1}</span></td>
                <td>${escapeHtml(r.student_name)}</td>
                <td><span class="total-score">${avg}</span></td>
                <td>${r.exam_count} 次</td>
            </tr>
        `;
    }).join('');
}

function showModal() {
    document.getElementById('modal').classList.add('show');
}

function closeModal() {
    document.getElementById('modal').classList.remove('show');
    editingId = null;
    currentFormType = null;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
        closeModal();
    }
});

document.getElementById('modal').addEventListener('click', (e) => {
    if (e.target.id === 'modal') {
        closeModal();
    }
});
