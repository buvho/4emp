const express = require('express');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = 3000;

// Middleware
app.use(express.static('public'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Banco de dados
const db = new sqlite3.Database('./aila_festas.db');

// Inicializar banco de dados
db.serialize(() => {
    // Tabela de kits
    db.run(`CREATE TABLE IF NOT EXISTS kits (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        nome TEXT NOT NULL,
        categoria TEXT NOT NULL,
        tema TEXT NOT NULL,
        descricao TEXT,
        preco DECIMAL(10,2),
        disponivel BOOLEAN DEFAULT 1,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Tabela de agendamentos
    db.run(`CREATE TABLE IF NOT EXISTS agendamentos (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        cliente_nome TEXT NOT NULL,
        cliente_telefone TEXT,
        kit_id INTEGER,
        data_evento TEXT NOT NULL,
        data_retirada TEXT,
        status TEXT DEFAULT 'agendado',
        valor_total DECIMAL(10,2),
        observacoes TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Inserir dados iniciais
    db.get("SELECT COUNT(*) as count FROM kits", (err, row) => {
        if (err) {
            console.error('Erro ao verificar kits:', err);
            return;
        }
        
        if (row.count === 0) {
            const kitsIniciais = [
                ['Kit Festa Infantil Básico', 'festa-media', 'Super Heróis', 'Kit completo para festa infantil com 20 convidados', 450.00],
                ['Kit Casamento Premium', 'evento-grande', 'Romântico', 'Kit luxuoso para cerimônia e recepção', 2500.00],
                ['Kit Aniversário Simples', 'pegue-monte', 'Fazendinha', 'Kit básico para festa familiar', 200.00],
                ['Kit Mesa Doce', 'mesa-pronta', 'Confeitaria', 'Mesa pronta com doces e decoração', 800.00]
            ];
            
            const stmt = db.prepare("INSERT INTO kits (nome, categoria, tema, descricao, preco) VALUES (?, ?, ?, ?, ?)");
            kitsIniciais.forEach(kit => {
                stmt.run(kit, (err) => {
                    if (err) console.error('Erro ao inserir kit inicial:', err);
                });
            });
            stmt.finalize();
            console.log('Dados iniciais inseridos com sucesso!');
        }
    });
});

// Rotas para páginas
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/kits', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'kits.html'));
});

app.get('/agendamentos', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'agendamentos.html'));
});

app.get('/relatorios', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'relatorios.html'));
});

//Kits
app.get('/api/kits', (req, res) => {
    db.all("SELECT * FROM kits ORDER BY categoria, nome", (err, rows) => {
        if (err) {
            console.error('Erro ao buscar kits:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.get('/api/kits/:id', (req, res) => {
    const id = req.params.id;
    console.log('Buscando kit ID:', id);
    
    db.get("SELECT * FROM kits WHERE id = ?", [id], (err, row) => {
        if (err) {
            console.error('Erro ao buscar kit:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        if (!row) {
            console.log('Kit não encontrado ID:', id);
            res.status(404).json({ error: 'Kit não encontrado' });
            return;
        }
        console.log('Kit encontrado:', row);
        res.json(row);
    });
});

app.post('/api/kits', (req, res) => {
    const { nome, categoria, tema, descricao, preco } = req.body;
    console.log('Adicionando kit:', { nome, categoria, tema, descricao, preco });
    
    db.run(
        "INSERT INTO kits (nome, categoria, tema, descricao, preco) VALUES (?, ?, ?, ?, ?)",
        [nome, categoria, tema, descricao, preco],
        function(err) {
            if (err) {
                console.error('Erro ao adicionar kit:', err);
                res.status(500).json({ error: err.message });
                return;
            }
            console.log('Kit adicionado com ID:', this.lastID);
            res.json({ id: this.lastID, message: 'Kit adicionado com sucesso!' });
        }
    );
});

app.put('/api/kits/:id', (req, res) => {
    const id = req.params.id;
    const { nome, categoria, tema, descricao, preco, disponivel } = req.body;
    console.log('Atualizando kit ID:', id, req.body);
    
    db.run(
        "UPDATE kits SET nome = ?, categoria = ?, tema = ?, descricao = ?, preco = ?, disponivel = ? WHERE id = ?",
        [nome, categoria, tema, descricao, preco, disponivel ? 1 : 0, id],
        function(err) {
            if (err) {
                console.error('Erro ao atualizar kit:', err);
                res.status(500).json({ error: err.message });
                return;
            }
            console.log('Kit atualizado. Changes:', this.changes);
            if (this.changes === 0) {
                res.status(404).json({ error: 'Kit não encontrado' });
                return;
            }
            res.json({ message: 'Kit atualizado com sucesso!' });
        }
    );
});

app.delete('/api/kits/:id', (req, res) => {
    const id = req.params.id;
    console.log('Excluindo kit ID:', id);
    
    db.get("SELECT COUNT(*) as count FROM agendamentos WHERE kit_id = ?", [id], (err, row) => {
        if (err) {
            console.error('Erro ao verificar agendamentos:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        
        if (row.count > 0) {
            console.log('Kit está vinculado a agendamentos. Count:', row.count);
            res.status(400).json({ error: 'Não é possível excluir este kit pois está vinculado a agendamentos.' });
            return;
        }
        
        db.run("DELETE FROM kits WHERE id = ?", [id], function(err) {
            if (err) {
                console.error('Erro ao excluir kit:', err);
                res.status(500).json({ error: err.message });
                return;
            }
            console.log('Kit excluído. Changes:', this.changes);
            if (this.changes === 0) {
                res.status(404).json({ error: 'Kit não encontrado' });
                return;
            }
            res.json({ message: 'Kit excluído com sucesso!' });
        });
    });
});

//Agendamentos
app.get('/api/agendamentos', (req, res) => {
    const query = `
        SELECT a.*, k.nome as kit_nome, k.tema as kit_tema 
        FROM agendamentos a 
        LEFT JOIN kits k ON a.kit_id = k.id 
        ORDER BY a.data_evento DESC
    `;
    
    db.all(query, (err, rows) => {
        if (err) {
            console.error('Erro ao buscar agendamentos:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.post('/api/agendamentos', (req, res) => {
    const { cliente_nome, cliente_telefone, kit_id, data_evento, data_retirada, valor_total, observacoes } = req.body;
    console.log('Criando agendamento:', req.body);
    
    db.run(
        `INSERT INTO agendamentos 
        (cliente_nome, cliente_telefone, kit_id, data_evento, data_retirada, valor_total, observacoes) 
        VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [cliente_nome, cliente_telefone, kit_id, data_evento, data_retirada, valor_total, observacoes],
        function(err) {
            if (err) {
                console.error('Erro ao criar agendamento:', err);
                res.status(500).json({ error: err.message });
                return;
            }
            console.log('Agendamento criado com ID:', this.lastID);
            res.json({ id: this.lastID, message: 'Agendamento criado com sucesso!' });
        }
    );
});

app.put('/api/agendamentos/:id/status', (req, res) => {
    const id = req.params.id;
    const { status } = req.body;
    console.log('Alterando status agendamento ID:', id, 'Status:', status);
    
    const statusValidos = ['agendado', 'confirmado', 'concluido', 'cancelado'];
    if (!statusValidos.includes(status)) {
        res.status(400).json({ error: 'Status inválido' });
        return;
    }
    
    db.run(
        "UPDATE agendamentos SET status = ? WHERE id = ?",
        [status, id],
        function(err) {
            if (err) {
                console.error('Erro ao alterar status:', err);
                res.status(500).json({ error: err.message });
                return;
            }
            console.log('Status alterado. Changes:', this.changes);
            if (this.changes === 0) {
                res.status(404).json({ error: 'Agendamento não encontrado' });
                return;
            }
            res.json({ message: `Agendamento ${status} com sucesso!` });
        }
    );
});

app.delete('/api/agendamentos/:id', (req, res) => {
    const id = req.params.id;
    console.log('Excluindo agendamento ID:', id);
    
    db.run("DELETE FROM agendamentos WHERE id = ?", [id], function(err) {
        if (err) {
            console.error('Erro ao excluir agendamento:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        console.log('Agendamento excluído. Changes:', this.changes);
        if (this.changes === 0) {
            res.status(404).json({ error: 'Agendamento não encontrado' });
            return;
        }
        res.json({ message: 'Agendamento excluído com sucesso!' });
    });
});

//Relatórios
app.get('/api/relatorios/kits-populares', (req, res) => {
    const query = `
        SELECT k.nome, k.tema, COUNT(a.id) as total_locacoes
        FROM kits k 
        LEFT JOIN agendamentos a ON k.id = a.kit_id 
        GROUP BY k.id 
        ORDER BY total_locacoes DESC
    `;

    db.all(query, (err, rows) => {
        if (err) {
            console.error('Erro ao buscar kits populares:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

app.get('/api/relatorios/financeiro', (req, res) => {
    const query = `
        SELECT 
            strftime('%Y-%m', data_evento) as mes,
            COUNT(*) as total_eventos,
            SUM(valor_total) as receita_total
        FROM agendamentos 
        WHERE status = 'concluido'
        GROUP BY mes 
        ORDER BY mes DESC
        LIMIT 6
    `;

    db.all(query, (err, rows) => {
        if (err) {
            console.error('Erro ao buscar dados financeiros:', err);
            res.status(500).json({ error: err.message });
            return;
        }
        res.json(rows);
    });
});

// Rota de saúde para teste
app.get('/api/health', (req, res) => {
    res.json({ status: 'OK', message: 'Servidor funcionando!' });
});

// Iniciar servidor
app.listen(PORT, () => {
    console.log(`🚀 Servidor rodando em http://localhost:${PORT}`);
    console.log(`📊 Acesse o sistema de gestão da Aila Festas!`);
});