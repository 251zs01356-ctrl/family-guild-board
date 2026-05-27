const socket = io();

const checkboxes = document.querySelectorAll('.quest-checkbox');
const questBoard = document.getElementById('questBoard');

function updateStyle(checkbox) {
    const span = checkbox.nextElementSibling;
    if (checkbox.checked) {
        span.classList.add('strikethrough');
    } else {
        span.classList.remove('strikethrough');
    }
}

function checkCompletion() {
    const allChecked = Array.from(checkboxes).every(cb => cb.checked);
    if (allChecked) {
        questBoard.classList.add('completed');
    } else {
        questBoard.classList.remove('completed');
    }
}

// 新規追加：サーバーから「現在の記憶」を受け取って画面に反映する
socket.on('init_state', (state) => {
    // state には { task1: true, task2: false... } のようなデータが入っている
    for (const taskId in state) {
        const targetCheckbox = document.getElementById(taskId);
        if (targetCheckbox) {
            targetCheckbox.checked = state[taskId];
            updateStyle(targetCheckbox);
        }
    }
    checkCompletion(); // 画面を開いた時点で全クリア状態かチェック
});

checkboxes.forEach(cb => {
    cb.addEventListener('change', (e) => {
        updateStyle(e.target);
        checkCompletion();

        const data = {
            taskId: e.target.id,
            checked: e.target.checked
        };
        socket.emit('quest_toggle', data);
    });
});

socket.on('quest_sync', (data) => {
    const targetCheckbox = document.getElementById(data.taskId);
    if (targetCheckbox) {
        targetCheckbox.checked = data.checked;
        updateStyle(targetCheckbox);
        checkCompletion();
    }
});