// =====================================================================
//  Helper functions
// =====================================================================

function cell(index) {
    return document.getElementById('c' + (index + 1));
}

function setCell(index, mark) {
    cell(index).textContent = mark;
}

function setLabel(id, text) {
    document.getElementById(id).textContent = text;
}

function addChatLine(text) {
    const chatLog = document.getElementById('chat-log');
    chatLog.value += text + '\n';
    chatLog.scrollTop = chatLog.scrollHeight;
}

// Adds a function to each cell that calls everything in cell click
// handlers.  The handlers will need the index rather than the button,
// so it's passed explicitly rather than using event.target .
const cellClickHandlers = [];
for (let i = 0; i < 9; i++) {
    cell(i).onclick = () => {
        for (const handler of [...cellClickHandlers]) {
            handler(i);
        }
    };
}

// Adds a function to the list of handlers and returns
// a function to call to remove the handler.
function onCellClick(handler) {
    cellClickHandlers.push(handler);
    return () => {
        const pos = cellClickHandlers.indexOf(handler);
        if (pos !== -1) cellClickHandlers.splice(pos, 1);
    };
}

// =====================================================================
//  Connection between tabs (Already works)
//  BroadcastChannel sends a message to every other tab that opened a
//  channel with the same name. It never sends back to yourself.
// =====================================================================
class Connection {
    constructor(room) {
        this.id = Math.random().toString(36).slice(2, 6);   // short random id for this tab
        this.channel = new BroadcastChannel('tictactoe-' + room);
        this.handlers = [];

        // Runs every time ANOTHER tab sends something on this channel.
        this.channel.onmessage = (event) => {
            const msg = event.data;
            console.log('received', msg);
            for (const handler of [...this.handlers]) {
                handler(msg);
            }
        };
    }

    // Send a message object to the other tab(s). Adds "from" = this tab's id.
    // Example: conn.send({ type: 'move', index: 4, n: 0 });
    // postMessage is an asynchronous method of BroadcastChannel
    send(msg) {
        const fullMsg = { ...msg, from: this.id };
        console.log('sent', fullMsg);
        this.channel.postMessage(fullMsg);
    }

    // Call handler(msg) for every incoming message.
    // Returns a function that can be called to stop listening
    // Example:
    //   const stop = conn.onMessage(msg => console.log(msg));
    //   stop();
    onMessage(handler) {
        this.handlers.push(handler);
        // When the returned function is called the handler is removed
        // Note: the handler is remembered through the closure
        return () => {
            this.handlers = this.handlers.filter(h => h !== handler);
        };
    }
}

// =====================================================================
//  Connect button + chat (this already works)
// =====================================================================
let conn = null;

document.getElementById('connect-btn').onclick = () => {
    const room = document.getElementById('room-txt').value || 'room-1';
    conn = new Connection(room);
    setLabel('tab-lbl', 'Connected as tab ' + conn.id);

    document.getElementById('connect-btn').disabled = true;
    document.getElementById('room-txt').disabled = true;
    document.getElementById('host-btn').disabled = false;
    document.getElementById('join-btn').disabled = false;
    document.getElementById('chat-txt').disabled = false;
    document.getElementById('chat-btn').disabled = false;

    // Show chat messages from the other tab
    // Note: This is a regular function, not asynchronous.
    // The asynchronous part comes from the fact that postMessage
    // sends messages asynchronously that are queued to be
    // handled one at a time by the channel's onmessage
    // function.
    conn.onMessage((msg) => {
        if (msg.type === 'chat') {
            addChatLine(msg.from + ': ' + msg.text);
        }
    });
};

document.getElementById('chat-btn').onclick = () => {
    const input = document.getElementById('chat-txt');
    if (input.value === '') return;
    conn.send({ type: 'chat', text: input.value });   // Send to the other tab
    addChatLine('me: ' + input.value);
    input.value = '';
};

document.getElementById('host-btn').onclick = () => {
    document.getElementById('host-btn').disabled = true;
    document.getElementById('join-btn').disabled = true;
    startAsHost();
};

document.getElementById('join-btn').onclick = () => {
    document.getElementById('host-btn').disabled = true;
    document.getElementById('join-btn').disabled = true;
    startAsGuest();
};


const TURN_TIME_MS = 60 * 1000;   // 60 seconds per move
let opponentId = null;            // the other player's tab id 


//function that checks the status of the board to see if there's a winner, loser, or draw. Receives an array of the board.
function checkWinner(board)
{
    return checkPossible(board,3,1,0) || checkPossible(board,1,3,0) || checkPossible(board,0,4,0) || checkPossible(board,0,2,2) || (board.includes(null) ? null:'draw');
}

//function that checks every possible winning combinations given a set of parameters. It receives the board as an array, the increment for every row,
//the increment for every cell, and an index to start checking combinations at
//ex.
//[0,1,2,
// 3,4,5,
// 6,7,8]
//(0,1,2),(3,4,5),(6,7,8) all have row increment of 1 and cell increment of 3
function checkPossible(board,rowIncrement,cellIncre,start) 
{
    let result = null;
    for (let x=start; x<=rowIncrement*2 + start;x=x+rowIncrement)//for loop that checks all combinations giving parameters
    {
        if (board[x]==board[x+cellIncre] && board[x]==board[x+cellIncre*2] && board[x]!=null) //if all the cells in a combination are the same and not null
        {
            result = board[x];
            break;
        }
        if (rowIncrement==0)
        {
            break;
        }
    }//end of for loop
    return result;
}


//function that creates a promise that waits for a empty cell to be clicked. If it is not clicked within a certain time limit, the promise is resolved as null.
//Recevies the board as an array and a time limit in ms.
function waitForClick(board, timeoutMs) {
    return new Promise((resolve) => {
        const stop = onCellClick((index) => {
            if (board[index]!==null) //if the cell clicked is not empty
            {
                return;
            }
            stop();
            resolve(index);
        });
        
        if (timeoutMs !== undefined)
        {
            setTimeout(()=>{stop();resolve(null);},timeoutMs); //add a timer that limits how long the promise will wait for the click
        }
    });
}


//function that creates a promise that waits for a message to be received. If it is not received, the promise is resolved as null.
//Recevies the possible types of messages as an array and a time limit in ms.
function waitForMessage(types, timeoutMs) {
    return new Promise((resolve) =>{
        const stop = conn.onMessage((msg)=>{
            if (!types.includes(msg.type))//if the message received is not one of the expected message types.
            {
                return;
            }
            stop();
            resolve(msg);
        });
        if (timeoutMs !== undefined)
        {
            setTimeout(()=>{stop();resolve(null);},timeoutMs); //add a timer that limits how long the promise will wait for the message
        }
        
    });
}


//function that allows the host to start a game once an opponent is found
async function startAsHost() {
    setLabel('game-over-lbl', 'Waiting for someone to join...');
    const hello = await waitForMessage(['hello'])
    opponentId = hello.from;
    conn.send({ type: 'welcome', to: opponentId });
    setLabel('game-over-lbl', '');
    await playGame('X');
}

//function that allows the opponent to join a game once a host is found
async function startAsGuest() {
    setLabel('game-over-lbl', 'Looking for a host...');
    while (true)
    {
        conn.send({ type: 'hello' });
        const welcome = await waitForMessage(['welcome'], 1000); //wait 1 sec to receive a welcome message. If its not received, send hello message again.
        if (welcome!== null && welcome.to == conn.id) //if the welcome message is not empty and the correct tab received the message
        {
            opponentId = welcome.from;
            break;
        }
    }
    setLabel('game-over-lbl', '');
    await playGame('O');
}


//async function that runs the game. Receives the tab's mark (either 'X' or 'O')
async function playGame(myMark) {
    const board = [null,null,null,null,null,null,null,null,null];
    let turn = 'X';
    let moveNumber = 0;
    setLabel('me-lbl',myMark);
    while (true) //while loop that keeps the game running while a winner/draw is not found
    {
        setLabel('next-lbl',turn);
        const endCountdown = startCountdown(TURN_TIME_MS);
        if (turn === myMark)//if the turn equals the tab's mark
        {
            let index = await waitForClick(board, TURN_TIME_MS);
            endCountdown();
            if (index !== null) //if an empty cell was clicked and the promise was not resolved to null
            {
                board[index]=myMark;
                setCell(index,myMark);
                conn.send({ type: 'move', index, n: moveNumber });
            }
            else //if the promised was resolved to null
            {
                conn.send({ type: 'forfeit'});
                setLabel('game-over-lbl','You ran out of time. You lose.');
                return; //end the game
            }
        }
        else //if the turn doesn't equal the tab's mark
        {
            let msg = await waitForMessage(['move', 'forfeit'], TURN_TIME_MS + 1000)
            endCountdown();
            if (msg === null || msg.type==='forfeit') //if the other tab didn't play their turn
            {
                setLabel('game-over-lbl','No move from your opponent in time. You win!');
                return;
            }
            else //if the other tab did play their turn.
            {
                board[msg.index]=turn;
                setCell(msg.index,turn);
            }
            
        }

        moveNumber++ //update the move counter
        turn = (turn == 'X') ? 'O' : 'X'; //change the turn

        if (checkWinner(board) !== null) //if a winner/draw was found
        {
            endCountdown;
            break;
        }
    }
    if (checkWinner(board) === 'draw') //if the game is a draw
    {
        setLabel('game-over-lbl',"It's a draw");
    }
    else if (checkWinner(board) === myMark) //if the winner is the tab's mark
    {
        setLabel('game-over-lbl','You win!');
    }
    else //if the winner is not the tab's mark
    {
        setLabel('game-over-lbl','You lose.');
    }
}


//function that starts a countdown to limit how long a turn can take. Receives a time limit in ms.
function startCountdown(ms) {
    const endTime = Date.now() + ms;
    const show = () => {
        const secondsLeft = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
        setLabel('timer-lbl',secondsLeft);
    };
    show();
    // This will call show every 0.25 seconds
    const interval = setInterval(show, 250);
    return () => {
        // Stops the interval
        clearInterval(interval);
        setLabel('timer-lbl','');
    };
}
