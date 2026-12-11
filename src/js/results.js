const Web3 = require('web3');
const contract = require('@truffle/contract');
const votingArtifacts = require('../../build/contracts/Voting.json');
var VotingContract = contract(votingArtifacts);

function escapeHtml(str) {
  var div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function getVotingStatus(startTs, endTs) {
  var now = Math.floor(Date.now() / 1000);
  if (startTs === 0 && endTs === 0) return 'Not Scheduled';
  if (now < startTs) return 'Upcoming';
  if (now >= startTs && now < endTs) return 'Active';
  return 'Ended';
}

window.addEventListener('load', function () {
  if (typeof window.ethereum === 'undefined') {
    $('#resultsMsg').html(
      '<p style="color: #ff6b6b;">MetaMask not detected. Please install MetaMask to view results.</p>'
    );
    return;
  }

  window.ethereum
    .request({ method: 'eth_requestAccounts' })
    .then(function () {
      VotingContract.setProvider(window.ethereum);
      VotingContract.defaults({ from: window.ethereum.selectedAddress });
      return VotingContract.deployed();
    })
    .then(function (instance) {
      // Fetch dates and candidates in parallel
      return Promise.all([
        instance.getDates(),
        instance.getCountCandidates(),
      ]).then(function (results) {
        return { instance: instance, dates: results[0], count: results[1] };
      });
    })
    .then(function (data) {
      var startTs = data.dates[0].toNumber();
      var endTs = data.dates[1].toNumber();
      var count = data.count.toNumber();
      var status = getVotingStatus(startTs, endTs);

      // Display voting status
      var statusClass = status === 'Active' ? '#4caf50' : status === 'Ended' ? '#ff6b6b' : '#ffa726';
      $('#votingStatus').html(
        '<span style="color: ' + statusClass + '; font-weight: bold;">' + status + '</span>'
      );

      if (startTs > 0 && endTs > 0) {
        var startDate = new Date(startTs * 1000);
        var endDate = new Date(endTs * 1000);
        $('#votingDates').text(startDate.toDateString() + ' - ' + endDate.toDateString());
      } else {
        $('#votingDates').text('Not set');
      }

      if (count === 0) {
        $('#resultsMsg').html('<p>No candidates registered yet.</p>');
        return;
      }

      // Fetch all candidates
      var promises = [];
      for (var i = 1; i <= count; i++) {
        promises.push(data.instance.getCandidate(i));
      }
      return Promise.all(promises);
    })
    .then(function (candidates) {
      if (!candidates) return;

      // Sort by vote count descending
      var sorted = candidates
        .map(function (c) {
          return {
            id: c[0].toNumber(),
            name: c[1],
            party: c[2],
            votes: c[3].toNumber(),
          };
        })
        .sort(function (a, b) {
          return b.votes - a.votes;
        });

      var totalVotes = sorted.reduce(function (sum, c) {
        return sum + c.votes;
      }, 0);

      $('#totalVotes').text(totalVotes);

      // Render results table
      sorted.forEach(function (c, index) {
        var percentage = totalVotes > 0 ? ((c.votes / totalVotes) * 100).toFixed(1) : 0;
        var isLeader = index === 0 && c.votes > 0;
        var row =
          '<tr' + (isLeader ? ' style="background-color: rgba(25, 138, 123, 0.3);"' : '') + '>' +
          '<td>' + (index + 1) + '</td>' +
          '<td>' + escapeHtml(c.name) + '</td>' +
          '<td>' + escapeHtml(c.party) + '</td>' +
          '<td>' + c.votes + '</td>' +
          '<td>' +
          '<div class="bar-container">' +
          '<div class="bar-fill" style="width: ' + percentage + '%;"></div>' +
          '</div>' +
          '<span class="bar-label">' + percentage + '%</span>' +
          '</td>' +
          '</tr>';
        $('#resultsTable').append(row);
      });
    })
    .catch(function (err) {
      console.error('Error:', err.message);
      $('#resultsMsg').html(
        '<p style="color: #ff6b6b;">Error loading results. Make sure MetaMask is connected.</p>'
      );
    });
});
