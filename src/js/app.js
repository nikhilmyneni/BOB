const Web3 = require('web3');
const contract = require('@truffle/contract');
const votingArtifacts = require('../../build/contracts/Voting.json');
var VotingContract = contract(votingArtifacts);

function escapeHtml(str) {
  var div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

window.App = {
  instance: null,

  eventStart: function () {
    window.ethereum
      .request({ method: 'eth_requestAccounts' })
      .then(function () {
        VotingContract.setProvider(window.ethereum);
        VotingContract.defaults({ from: window.ethereum.selectedAddress });

        App.account = window.ethereum.selectedAddress;
        $('#accountAddress').html('Your Account: ' + App.account);

        return VotingContract.deployed();
      })
      .then(function (instance) {
        App.instance = instance;
        return instance.getCountCandidates();
      })
      .then(function (countCandidates) {
        var count = countCandidates.toNumber();

        // Load candidates with Promise.all for correct order
        var promises = [];
        for (var i = 1; i <= count; i++) {
          promises.push(App.instance.getCandidate(i));
        }
        return Promise.all(promises);
      })
      .then(function (results) {
        results.forEach(function (data) {
          var id = data[0];
          var name = escapeHtml(data[1]);
          var party = escapeHtml(data[2]);
          var voteCount = data[3];
          var row =
            '<tr><td><input class="form-check-input" type="radio" name="candidate" value="' +
            id + '" id="candidate-' + id + '"> ' + name +
            '</td><td>' + party +
            '</td><td>' + voteCount +
            '</td></tr>';
          $('#boxCandidate').append(row);
        });

        // Load voting dates
        return App.instance.getDates();
      })
      .then(function (result) {
        var startDate = new Date(result[0] * 1000);
        var endDate = new Date(result[1] * 1000);
        if (result[0] > 0 && result[1] > 0) {
          $('#dates').text(startDate.toDateString() + ' - ' + endDate.toDateString());
        } else {
          $('#dates').text('Not set yet');
        }

        // Check if user already voted
        return App.instance.checkVote();
      })
      .then(function (voted) {
        if (!voted) {
          $('#voteButton').attr('disabled', false);
        } else {
          $('#msg').html('<p>You have already voted.</p>');
        }
      })
      .catch(function (err) {
        console.error('ERROR! ' + err.message);
        $('#msg').html('<p style="color: #ff6b6b;">Error loading voting data. Make sure MetaMask is connected.</p>');
      });
  },

  vote: function () {
    var candidateID = $("input[name='candidate']:checked").val();
    if (!candidateID) {
      $('#msg').html('<p>Please select a candidate before voting.</p>');
      return;
    }

    $('#voteButton').attr('disabled', true);
    $('#msg').html('<p>Submitting your vote...</p>');

    App.instance
      .vote(parseInt(candidateID))
      .then(function () {
        $('#msg').html('<p style="color: #4caf50;">Vote cast successfully!</p>');
        // Update the vote count in the table dynamically
        var row = $('#candidate-' + candidateID).closest('tr');
        var countCell = row.find('td:last');
        countCell.text(parseInt(countCell.text()) + 1);
        // Disable all radio buttons
        $("input[name='candidate']").attr('disabled', true);
      })
      .catch(function (err) {
        $('#voteButton').attr('disabled', false);
        var message = err.message || 'Voting failed';
        if (message.includes('Already voted')) {
          message = 'You have already voted.';
        } else if (message.includes('Voting is not active')) {
          message = 'Voting is not currently active.';
        }
        $('#msg').html('<p style="color: #ff6b6b;">' + escapeHtml(message) + '</p>');
        console.error('Vote error:', err.message);
      });
  },
};

window.addEventListener('load', function () {
  if (typeof window.ethereum !== 'undefined') {
    console.log('MetaMask detected');
    window.App.eventStart();
  } else {
    $('#msg').html(
      '<p style="color: #ff6b6b;">MetaMask not detected. Please install MetaMask to use this application.</p>'
    );
  }
});
