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
        if ($('#accountAddress').length) {
          $('#accountAddress').html('Your Account: ' + App.account);
        }

        return VotingContract.deployed();
      })
      .then(function (instance) {
        App.instance = instance;

        // Add Candidate button
        $('#addCandidate').click(function () {
          var name = $('#name').val().trim();
          var party = $('#party').val().trim();

          if (!name || !party) {
            $('#adminMsg').html('<p style="color: #ff6b6b;">Please enter both name and party.</p>');
            return;
          }

          $('#adminMsg').html('<p>Adding candidate...</p>');
          instance
            .addCandidate(name, party)
            .then(function () {
              $('#adminMsg').html('<p style="color: #4caf50;">Candidate "' + escapeHtml(name) + '" added successfully!</p>');
              $('#name').val('');
              $('#party').val('');
            })
            .catch(function (err) {
              var message = err.message || 'Failed to add candidate';
              if (message.includes('Only owner')) {
                message = 'Only the contract owner can add candidates.';
              }
              $('#adminMsg').html('<p style="color: #ff6b6b;">' + escapeHtml(message) + '</p>');
            });
        });

        // Set Dates button
        $('#addDate').click(function () {
          var startInput = document.getElementById('startDate').value;
          var endInput = document.getElementById('endDate').value;

          if (!startInput || !endInput) {
            $('#adminMsg').html('<p style="color: #ff6b6b;">Please select both start and end dates.</p>');
            return;
          }

          var startDate = Math.floor(Date.parse(startInput) / 1000);
          var endDate = Math.floor(Date.parse(endInput) / 1000);

          if (endDate <= startDate) {
            $('#adminMsg').html('<p style="color: #ff6b6b;">End date must be after start date.</p>');
            return;
          }

          $('#adminMsg').html('<p>Setting voting dates...</p>');
          instance
            .setDates(startDate, endDate)
            .then(function () {
              $('#adminMsg').html('<p style="color: #4caf50;">Voting dates set successfully!</p>');
            })
            .catch(function (err) {
              var message = err.message || 'Failed to set dates';
              if (message.includes('Dates already set')) {
                message = 'Voting dates have already been set.';
              } else if (message.includes('Only owner')) {
                message = 'Only the contract owner can set dates.';
              }
              $('#adminMsg').html('<p style="color: #ff6b6b;">' + escapeHtml(message) + '</p>');
            });
        });

        // Show current dates
        return instance.getDates();
      })
      .then(function (result) {
        if (result[0] > 0 && result[1] > 0) {
          var startDate = new Date(result[0] * 1000);
          var endDate = new Date(result[1] * 1000);
          $('#currentDates').text('Current: ' + startDate.toDateString() + ' - ' + endDate.toDateString());
        }
      })
      .catch(function (err) {
        console.error('ERROR! ' + err.message);
        $('#adminMsg').html('<p style="color: #ff6b6b;">Error connecting. Make sure MetaMask is connected.</p>');
      });
  },
};

window.addEventListener('load', function () {
  if (typeof window.ethereum !== 'undefined') {
    console.log('MetaMask detected');
    window.App.eventStart();
  } else {
    $('#adminMsg').html(
      '<p style="color: #ff6b6b;">MetaMask not detected. Please install MetaMask to use this application.</p>'
    );
  }
});
